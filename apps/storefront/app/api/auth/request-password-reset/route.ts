import { NextResponse } from "next/server"
import { z } from "zod"
import { addOutboxEmail } from "@/lib/services/email-outbox.service"
import { buildPasswordResetEmail } from "@/lib/services/email-templates.service"
import { getUserByEmail, setResetToken } from "@/lib/services/users.service"
import { futureDate, generateToken } from "@/lib/tokens"
import { getPublicAppUrl } from "@/lib/public-url"
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rate-limit"

const schema = z.object({ email: z.string().email() })

export async function POST(request: Request) {
  try {
    const body = schema.parse(await request.json())
    const rateLimit = await checkRateLimit({ namespace: "password-reset", identifier: `${getClientIp(request)}:${body.email}`, limit: 5, windowSeconds: 900 })
    if (!rateLimit.allowed) return rateLimitResponse(rateLimit.retryAfter)
    const user = await getUserByEmail(body.email)

    if (!user) {
      return NextResponse.json({ ok: true })
    }

    const token = generateToken()
    const expiresAt = futureDate(30)
    await setResetToken(user.id, token, expiresAt)

    const origin = await getPublicAppUrl()
    const resetLink = `${origin}/reset-password?token=${token}`
    const emailTemplate = await buildPasswordResetEmail({
      name: user.name,
      resetUrl: resetLink,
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
      resetLink: process.env.NODE_ENV === "production" ? undefined : resetLink,
    })
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 })
  }
}
