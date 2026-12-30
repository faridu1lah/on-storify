import { NextResponse } from "next/server"
import { z } from "zod"
import { getShopDeliveryCountries, isCountryDeliverable, normalizeCountryCode } from "@/lib/services/delivery-countries.service"
import { evaluateDiscountCode } from "@/lib/services/discounts.service"
import { roundCurrency } from "@/lib/services/shared/currency"
import { evaluateShippingCost } from "@/lib/services/shipping-rules.service"

const schema = z.object({
  country: z.string().min(1),
  state: z.string().optional().default(""),
  subtotal: z.number().nonnegative(),
  discount: z.object({
    code: z.string().min(1),
    lines: z.array(z.object({ collection: z.string(), total: z.number().nonnegative() })),
  }).optional(),
})

export async function POST(request: Request) {
  try {
    const body = schema.parse(await request.json())
    const allowedCountries = await getShopDeliveryCountries()
    const countryCode = normalizeCountryCode(body.country)
    if (!isCountryDeliverable(countryCode, allowedCountries)) {
      return NextResponse.json({ error: "Shipping is not available for this country." }, { status: 400 })
    }

    let shippingSubtotal = roundCurrency(body.subtotal)
    if (body.discount && shippingSubtotal > 0) {
      const totals: Record<string, number> = Object.create(null)
      for (const line of body.discount.lines) {
        totals[line.collection] = (totals[line.collection] ?? 0) + line.total
      }
      const result = await evaluateDiscountCode(body.discount.code, shippingSubtotal, totals)
      if (result.valid) shippingSubtotal = result.totalAfterDiscount
    }
    const shipping = await evaluateShippingCost(countryCode, body.state, shippingSubtotal)
    return NextResponse.json({
      shipping: {
        subtotal: shippingSubtotal,
        cost: shipping.cost,
        freeShippingAt: shipping.freeShippingAt,
        ruleId: shipping.ruleId,
        ruleName: shipping.ruleName,
      },
      allowedCountries,
    })
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: err.issues[0]?.message || "Invalid request" }, { status: 400 })
    }
    return NextResponse.json({ error: "Failed to calculate shipping" }, { status: 500 })
  }
}
