import { NextResponse } from "next/server"
import { z } from "zod"
import { requireUser } from "@/lib/auth-guard"
import { clearUserCart, getUserCart, removeCartItem, upsertCartItem } from "@/lib/services/carts.service"

const upsertSchema = z.object({
  productId: z.string().min(1),
  variantId: z.string().optional(),
  quantity: z.number().int().min(1),
})

const removeSchema = z.object({
  productId: z.string().min(1),
  variantId: z.string().optional(),
})

export async function GET() {
  const { user, error } = await requireUser()
  if (error || !user) return error

  const items = await getUserCart(user.id)
  return NextResponse.json({ items })
}

export async function PUT(request: Request) {
  const { user, error } = await requireUser()
  if (error || !user) return error

  try {
    const body = upsertSchema.parse(await request.json())
    await upsertCartItem(user.id, body)
    return NextResponse.json({ ok: true })
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Invalid request" }, { status: 400 })
  }
}

export async function DELETE(request: Request) {
  const { user, error } = await requireUser()
  if (error || !user) return error

  const text = await request.text()
  if (!text) {
    await clearUserCart(user.id)
    return NextResponse.json({ ok: true })
  }

  try {
    const body = removeSchema.parse(JSON.parse(text))
    await removeCartItem(user.id, body)
    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 })
  }
}
