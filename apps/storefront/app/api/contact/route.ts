import { readConnection } from "@/lib/services/connections.service"
import { NextResponse } from "next/server"
import { z } from "zod"
import { addOutboxEmail } from "@/lib/services/email-outbox.service"
import { buildContactAutoReplyEmail, buildContactMessageEmail } from "@/lib/services/email-templates.service"
import { getCompanySettings } from "@/lib/services/company.service"
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rate-limit"

const contactSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email(),
  phone: z.string().trim().max(100).optional().default(""),
  subject: z.string().trim().min(3).max(160),
  message: z.string().trim().min(10).max(4000),
})

export async function POST(request: Request) {
  try {
    const rateLimit = await checkRateLimit({ namespace: "contact", identifier: getClientIp(request), limit: 5, windowSeconds: 3600 })
    if (!rateLimit.allowed) return rateLimitResponse(rateLimit.retryAfter)
    const payload = contactSchema.parse(await request.json())
    const settings = await getCompanySettings()
    const toEmail = settings.contactEmail || (await readConnection("smtp"))?.fromAddress || ""

    if (!toEmail) {
      return NextResponse.json({ error: "Contact email is not configured yet." }, { status: 400 })
    }

    const shopMessage = await buildContactMessageEmail({
      senderName: payload.name,
      senderEmail: payload.email,
      senderPhone: payload.phone,
      subject: payload.subject,
      message: payload.message,
    })

    await addOutboxEmail({
      toEmail,
      subject: shopMessage.subject,
      body: `${shopMessage.text}\n\nReply-to: ${payload.email}`,
      html: shopMessage.html,
      replyTo: payload.email,
    })

    const autoReply = await buildContactAutoReplyEmail({
      senderName: payload.name,
      subject: payload.subject,
      message: payload.message,
    })

    await addOutboxEmail({
      toEmail: payload.email,
      subject: autoReply.subject,
      body: autoReply.text,
      html: autoReply.html,
    })

    return NextResponse.json({ ok: true })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues[0]?.message || "Invalid request payload" }, { status: 400 })
    }
    return NextResponse.json({ error: "Failed to send message" }, { status: 500 })
  }
}
