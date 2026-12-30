import { NextResponse } from "next/server"
import { z } from "zod"
import { requireUser } from "@/lib/auth-guard"
import { addWishlistItem, getUserWishlistProductIds, getUserWishlistProducts, removeWishlistItem } from "@/lib/services/wishlists.service"

const schema = z.object({
  productId: z.string().min(1),
})

export async function GET() {
  const { user, error } = await requireUser()
  if (error || !user) return error

  const [productIds, products] = await Promise.all([
    getUserWishlistProductIds(user.id),
    getUserWishlistProducts(user.id),
  ])

  return NextResponse.json({ productIds, products })
}

export async function POST(request: Request) {
  const { user, error } = await requireUser()
  if (error || !user) return error

  try {
    const body = schema.parse(await request.json())
    await addWishlistItem(user.id, body.productId)
    return NextResponse.json({ ok: true })
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: "Invalid request", details: err.flatten() }, { status: 400 })
    }

    return NextResponse.json({ error: "Failed to update wishlist" }, { status: 500 })
  }
}

export async function DELETE(request: Request) {
  const { user, error } = await requireUser()
  if (error || !user) return error

  try {
    const body = schema.parse(await request.json())
    await removeWishlistItem(user.id, body.productId)
    return NextResponse.json({ ok: true })
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: "Invalid request", details: err.flatten() }, { status: 400 })
    }

    return NextResponse.json({ error: "Failed to update wishlist" }, { status: 500 })
  }
}
