import { NextResponse } from "next/server"
import { z } from "zod"
import { subscribeEmailToNewsletter } from "@/lib/services/users.service"
import { getActivePopupDiscountById } from "@/lib/services/discounts.service"
import { buildNewsletterDiscountEmail } from "@/lib/services/email-templates.service"
import { addOutboxEmail } from "@/lib/services/email-outbox.service"
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rate-limit"

const newsletterSchema = z.object({
  email: z.string().trim().email(),
  discountId: z.string().uuid().optional(),
})

export async function POST(request: Request) {
  try {
    const payload = newsletterSchema.parse(await request.json())
    const rateLimit = await checkRateLimit({ namespace: "newsletter", identifier: `${getClientIp(request)}:${payload.email}`, limit: 3, windowSeconds: 3600 })
    if (!rateLimit.allowed) return rateLimitResponse(rateLimit.retryAfter)
    await subscribeEmailToNewsletter(payload.email)
    if (payload.discountId) {
      const discount = await getActivePopupDiscountById(payload.discountId)
      if (!discount) return NextResponse.json({ error: "Discount is no longer available" }, { status: 400 })
      const email = await buildNewsletterDiscountEmail({
        discountCode: discount.code,
        discountType: discount.type,
        discountValue: discount.value,
        minTotal: discount.minTotal,
        collectionTitle: discount.collectionTitle,
      })
      await addOutboxEmail({ toEmail: payload.email, subject: email.subject, body: email.text, html: email.html, attachments: email.attachments })
    }
    return NextResponse.json({ ok: true })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues[0]?.message || "Invalid email address" }, { status: 400 })
    }
    return NextResponse.json({ error: "Failed to subscribe" }, { status: 500 })
  }
}
