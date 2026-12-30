import { NextResponse } from "next/server"
import { syncMolliePaymentForOrder } from "@/lib/services/orders.service"

export async function POST(request: Request) {
  try {
    const contentType = request.headers.get("content-type") || ""
    let paymentId = ""

    if (contentType.includes("application/x-www-form-urlencoded")) {
      const body = await request.text()
      paymentId = new URLSearchParams(body).get("id")?.trim() || ""
    } else {
      const formData = await request.formData().catch(() => null)
      paymentId = typeof formData?.get("id") === "string" ? String(formData.get("id")).trim() : ""
    }

    if (!paymentId) {
      return NextResponse.json({ ok: true })
    }

    const result = await fetchOrderNumberByPaymentId(paymentId)
    if (result) {
      await syncMolliePaymentForOrder(result)
    }

    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error("Mollie webhook sync failed", error)
    return NextResponse.json({ ok: false }, { status: 503 })
  }
}

async function fetchOrderNumberByPaymentId(paymentId: string) {
  const { query } = await import("@/lib/db")
  const result = await query<{ order_number: string }>(
    `SELECT order_number
     FROM orders
     WHERE payment_provider = 'mollie'
       AND payment_provider_id = $1
     LIMIT 1`,
    [paymentId]
  )

  return result.rows[0]?.order_number ?? null
}
