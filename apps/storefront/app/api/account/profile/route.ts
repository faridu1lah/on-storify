import { NextResponse } from "next/server"
import { z } from "zod"
import { requireUser } from "@/lib/auth-guard"
import { setSessionCookie, signSessionToken } from "@/lib/auth"
import { getUserByEmail, getUserProfile, updateUserProfile } from "@/lib/services/users.service"
import { requestUserEmailChange } from "@/lib/services/users.service"
import { addOutboxEmail } from "@/lib/services/email-outbox.service"
import { buildVerificationEmail } from "@/lib/services/email-templates.service"
import { futureDate, generateToken } from "@/lib/tokens"
import { getPublicAppUrl } from "@/lib/public-url"

const schema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  phone: z.string().max(30).optional().default(""),
  newsletterSubscribed: z.boolean().default(false),
})

export async function GET() {
  const { user, error } = await requireUser()
  if (error || !user) return error

  let profile = await getUserProfile(user.id)
  if (!profile) {
    const dbUser = await getUserByEmail(user.email)
    if (dbUser?.id) {
      profile = await getUserProfile(dbUser.id)
    }
  }

  if (!profile) {
    return NextResponse.json({
      profile: {
        name: user.name,
        email: user.email,
        phone: "",
        newsletterSubscribed: false,
      },
    })
  }

  return NextResponse.json({ profile })
}

export async function PATCH(request: Request) {
  const { user, error } = await requireUser()
  if (error || !user) return error

  try {
    const body = schema.parse(await request.json())
    let targetUserId = user.id
    const currentProfile = await getUserProfile(user.id)
    if (!currentProfile) {
      const dbUser = await getUserByEmail(user.email)
      if (dbUser?.id) {
        targetUserId = dbUser.id
      }
    }

    const profile = await updateUserProfile(targetUserId, body)
    const requestedEmail = body.email.toLowerCase().trim()
    const emailVerificationSent = requestedEmail !== user.email.toLowerCase()
    if (emailVerificationSent) {
      const token = generateToken()
      await requestUserEmailChange(targetUserId, requestedEmail, token, futureDate(60))
      const email = await buildVerificationEmail({ name: profile.name, verificationUrl: `${await getPublicAppUrl()}/verify-email?token=${token}` })
      await addOutboxEmail({ toEmail: requestedEmail, subject: email.subject, body: email.text, html: email.html, attachments: email.attachments })
    }

    const response = NextResponse.json({ ok: true, profile, emailVerificationSent })
    const token = await signSessionToken({
      id: targetUserId,
      email: profile.email,
      name: profile.name,
      role: user.role,
      scopes: user.scopes,
      sessionVersion: user.sessionVersion,
    })
    setSessionCookie(response, token, request)
    return response
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: "Invalid request", details: err.flatten() }, { status: 400 })
    }

    if (typeof err === "object" && err !== null && "code" in err && (err as { code?: string }).code === "23505") {
      return NextResponse.json({ error: "Email is already in use" }, { status: 409 })
    }

    return NextResponse.json({ error: err instanceof Error ? err.message : "Failed to update profile" }, { status: 500 })
  }
}
