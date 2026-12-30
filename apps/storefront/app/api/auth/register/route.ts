import { NextResponse } from "next/server"
import bcrypt from "bcryptjs"
import { z } from "zod"
import { addOutboxEmail } from "@/lib/services/email-outbox.service"
import { buildVerificationEmail } from "@/lib/services/email-templates.service"
import { createCustomerUser, getUserByEmail, setVerificationToken } from "@/lib/services/users.service"
import { futureDate, generateToken } from "@/lib/tokens"
import { getPublicAppUrl } from "@/lib/public-url"
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rate-limit"

const schema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  password: z.string().min(8),
})

export async function POST(request: Request) {
  try {
    const body = schema.parse(await request.json())
    const email = body.email.toLowerCase().trim()
    const rateLimit = await checkRateLimit({ namespace: "register", identifier: getClientIp(request), limit: 5, windowSeconds: 3600 })
    if (!rateLimit.allowed) return rateLimitResponse(rateLimit.retryAfter)
    const origin = await getPublicAppUrl()

    const existing = await getUserByEmail(email)
    if (existing) {
      await bcrypt.hash(body.password, 12)
      if (!existing.email_verified) {
        const token = generateToken()
        await setVerificationToken(existing.id, token, futureDate(60))
        const emailTemplate = await buildVerificationEmail({
          name: existing.name,
          verificationUrl: `${origin}/verify-email?token=${token}`,
        })
        await addOutboxEmail({
          toEmail: existing.email,
          subject: emailTemplate.subject,
          body: emailTemplate.text,
          html: emailTemplate.html,
          attachments: emailTemplate.attachments,
        })
      }
      return NextResponse.json({
        ok: true,
        code: "REGISTRATION_ACCEPTED",
      })
    }

    const passwordHash = await bcrypt.hash(body.password, 12)
    const user = await createCustomerUser({
      email,
      name: body.name,
      passwordHash,
    })
    const token = generateToken()
    const expiresAt = futureDate(60)
    await setVerificationToken(user.id, token, expiresAt)

    const verificationLink = `${origin}/verify-email?token=${token}`
    const emailTemplate = await buildVerificationEmail({
      name: user.name,
      verificationUrl: verificationLink,
    })

    await addOutboxEmail({
      toEmail: user.email,
      subject: emailTemplate.subject,
      body: emailTemplate.text,
      html: emailTemplate.html,
      attachments: emailTemplate.attachments,
    })

    return NextResponse.json({
      ok: true,
      code: "REGISTRATION_ACCEPTED",
    })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ code: "INVALID_REQUEST", details: error.flatten() }, { status: 400 })
    }

    return NextResponse.json({ code: "REGISTRATION_FAILED" }, { status: 500 })
  }
}
