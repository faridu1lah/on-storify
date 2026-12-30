import { NextResponse } from "next/server"
import { z } from "zod"
import { requireScope } from "@/lib/auth-guard"
import { recordReturn, getAdminOrders, updateCodPaymentStatus, updateOrderStatus } from "@/lib/services/orders.service"

const orderStatusSchema = z.object({
  orderId: z.string().uuid(),
  status: z.enum(["processing", "shipped", "delivered", "cancelled"]),
  trackingNumber: z.string().url().refine((value) => /^https?:\/\//i.test(value), "Tracking link must use HTTP or HTTPS").optional(),
})

const paymentStatusSchema = z.object({
  orderId: z.string().uuid(),
  paymentStatus: z.enum(["pending", "paid"]),
})

const returnSchema = z.object({
  orderId: z.string().uuid(),
  itemId: z.string().uuid(),
  expectedReturned: z.number().int().nonnegative(),
  quantity: z.number().int().positive(),
  restock: z.boolean(),
})

const schema = z.union([orderStatusSchema, paymentStatusSchema, returnSchema])

export async function GET() {
  const { error } = await requireScope("orders.read")
  if (error) return error

  const orders = await getAdminOrders()
  return NextResponse.json({ orders })
}

export async function PATCH(request: Request) {
  const { error } = await requireScope("orders.write")
  if (error) return error

  try {
    const payload = schema.parse(await request.json())
    if ("itemId" in payload) {
      await recordReturn(payload)
    } else if ("paymentStatus" in payload) {
      const updated = await updateCodPaymentStatus(payload.orderId, payload.paymentStatus)
      if (!updated) return NextResponse.json({ error: "Only COD payment status can be changed manually" }, { status: 400 })
    } else {
      await updateOrderStatus(payload.orderId, payload.status, payload.trackingNumber)
    }
    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 })
  }
}
