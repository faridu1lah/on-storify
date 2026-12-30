import { NextResponse } from "next/server"
import { z } from "zod"
import { requireScope } from "@/lib/auth-guard"
import { createDiscount, deleteDiscount, getAdminDiscounts, updateDiscount } from "@/lib/services/discounts.service"

const discountSchema = z.object({
  id: z.string().uuid().optional(),
  code: z.string().min(1),
  type: z.enum(["percent", "fixed"]),
  value: z.number().positive(),
  minTotal: z.number().nonnegative().nullable().optional(),
  startsAt: z.string().datetime().nullable().optional(),
  endsAt: z.string().datetime().nullable().optional(),
  isActive: z.boolean().default(true),
  showInPopup: z.boolean().default(false),
  collectionId: z.string().uuid().nullable().optional(),
  promotionalText: z.string().max(180).nullable().optional(),
})

const deleteSchema = z.object({ id: z.string().uuid() })

export async function GET() {
  const { error } = await requireScope("discounts.read")
  if (error) return error

  const discounts = await getAdminDiscounts()
  return NextResponse.json({ discounts })
}

export async function POST(request: Request) {
  const { error } = await requireScope("discounts.write")
  if (error) return error

  try {
    const payload = discountSchema.parse(await request.json())
    const id = await createDiscount(payload)
    return NextResponse.json({ ok: true, id })
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: err.issues[0]?.message || "Invalid request" }, { status: 400 })
    }
    if (typeof err === "object" && err !== null && "code" in err && (err as { code?: string }).code === "23505") {
      return NextResponse.json({ error: "Discount code already exists" }, { status: 409 })
    }
    return NextResponse.json({ error: "Failed to create discount" }, { status: 500 })
  }
}

export async function PATCH(request: Request) {
  const { error } = await requireScope("discounts.write")
  if (error) return error

  try {
    const payload = discountSchema.extend({ id: z.string().uuid() }).parse(await request.json())
    await updateDiscount(payload)
    return NextResponse.json({ ok: true })
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: err.issues[0]?.message || "Invalid request" }, { status: 400 })
    }
    if (typeof err === "object" && err !== null && "code" in err && (err as { code?: string }).code === "23505") {
      return NextResponse.json({ error: "Discount code already exists" }, { status: 409 })
    }
    return NextResponse.json({ error: "Failed to update discount" }, { status: 500 })
  }
}

export async function DELETE(request: Request) {
  const { error } = await requireScope("discounts.write")
  if (error) return error

  try {
    const payload = deleteSchema.parse(await request.json())
    await deleteDiscount(payload.id)
    return NextResponse.json({ ok: true })
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: err.issues[0]?.message || "Invalid request" }, { status: 400 })
    }
    return NextResponse.json({ error: "Failed to delete discount" }, { status: 500 })
  }
}
