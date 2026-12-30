import { NextResponse } from "next/server"
import { z } from "zod"
import { evaluateDiscountCode } from "@/lib/services/discounts.service"

const schema = z.object({
  code: z.string().min(1),
  subtotal: z.number().positive(),
  items: z.array(z.object({ collectionSlug: z.string(), lineTotal: z.number().nonnegative() })).default([]),
})

export async function POST(request: Request) {
  try {
    const payload = schema.parse(await request.json())
    const collectionSubtotals = payload.items.reduce<Record<string, number>>((totals, item) => {
      totals[item.collectionSlug] = (totals[item.collectionSlug] ?? 0) + item.lineTotal
      return totals
    }, {})
    const evaluated = await evaluateDiscountCode(payload.code, payload.subtotal, collectionSubtotals)
    if (!evaluated.valid) {
      return NextResponse.json({ error: evaluated.reason }, { status: 400 })
    }

    return NextResponse.json({
      ok: true,
      discount: {
        id: evaluated.id,
        code: evaluated.code,
        type: evaluated.type,
        value: evaluated.value,
        minTotal: evaluated.minTotal,
        discountAmount: evaluated.discountAmount,
        subtotal: evaluated.subtotal,
        totalAfterDiscount: evaluated.totalAfterDiscount,
      },
    })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues[0]?.message || "Invalid request" }, { status: 400 })
    }
    return NextResponse.json({ error: "Failed to apply discount" }, { status: 500 })
  }
}
