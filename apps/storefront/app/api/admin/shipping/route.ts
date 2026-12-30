import { NextResponse } from "next/server"
import { z } from "zod"
import { requireScope } from "@/lib/auth-guard"
import { createShippingRule, deleteShippingRule, getAdminShippingRules, updateShippingRule } from "@/lib/services/shipping-rules.service"

const shippingRuleSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().min(1),
  countryCode: z.string().trim().max(2).nullable().optional(),
  stateCode: z.string().trim().max(16).nullable().optional(),
  minTotal: z.number().nonnegative().nullable().optional(),
  maxTotal: z.number().nonnegative().nullable().optional(),
  cost: z.number().nonnegative(),
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().default(0),
})

const deleteSchema = z.object({ id: z.string().uuid() })

export async function GET() {
  const { error } = await requireScope("shipping.read")
  if (error) return error

  const rules = await getAdminShippingRules()
  return NextResponse.json({ rules })
}

export async function POST(request: Request) {
  const { error } = await requireScope("shipping.write")
  if (error) return error

  try {
    const payload = shippingRuleSchema.parse(await request.json())
    if (payload.maxTotal != null && payload.minTotal != null && payload.maxTotal < payload.minTotal) {
      return NextResponse.json({ error: "Max total must be greater than or equal to min total" }, { status: 400 })
    }

    const id = await createShippingRule(payload)
    return NextResponse.json({ ok: true, id })
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: err.issues[0]?.message || "Invalid request" }, { status: 400 })
    }
    return NextResponse.json({ error: "Failed to create shipping rule" }, { status: 500 })
  }
}

export async function PATCH(request: Request) {
  const { error } = await requireScope("shipping.write")
  if (error) return error

  try {
    const payload = shippingRuleSchema.extend({ id: z.string().uuid() }).parse(await request.json())
    if (payload.maxTotal != null && payload.minTotal != null && payload.maxTotal < payload.minTotal) {
      return NextResponse.json({ error: "Max total must be greater than or equal to min total" }, { status: 400 })
    }

    await updateShippingRule(payload)

    return NextResponse.json({ ok: true })
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: err.issues[0]?.message || "Invalid request" }, { status: 400 })
    }
    return NextResponse.json({ error: "Failed to update shipping rule" }, { status: 500 })
  }
}

export async function DELETE(request: Request) {
  const { error } = await requireScope("shipping.write")
  if (error) return error

  try {
    const payload = deleteSchema.parse(await request.json())
    await deleteShippingRule(payload.id)
    return NextResponse.json({ ok: true })
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: err.issues[0]?.message || "Invalid request" }, { status: 400 })
    }
    return NextResponse.json({ error: "Failed to delete shipping rule" }, { status: 500 })
  }
}
