import { NextResponse } from "next/server"
import { z } from "zod"
import { requireUser } from "@/lib/auth-guard"
import { restartMolliePaymentForUserOrder } from "@/lib/services/orders.service"

const schema = z.object({
  orderNumber: z.string().min(1),
})

export async function POST(request: Request) {
  const { user, error } = await requireUser()
  if (error || !user) return error

  try {
    const body = schema.parse(await request.json().catch(() => ({})))
    const result = await restartMolliePaymentForUserOrder(body.orderNumber.trim(), user.id)

    if (result.kind === "paid") {
      return NextResponse.json({
        ok: true,
        orderNumber: result.orderNumber,
        redirectPath: `/checkout/confirmation?order=${encodeURIComponent(result.orderNumber)}&provider=mollie`,
      })
    }

    return NextResponse.json({
      ok: true,
      redirectUrl: result.checkoutUrl,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to restart payment."
    return NextResponse.json({ error: message }, { status: 400 })
  }
}
