import { NextResponse } from "next/server"
import { requireUser } from "@/lib/auth-guard"
import { getUserOrders } from "@/lib/services/orders.service"

export async function GET() {
  const { user, error } = await requireUser()
  if (error || !user) return error

  const orders = await getUserOrders(user.id)
  return NextResponse.json({ orders })
}
