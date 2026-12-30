import { NextResponse } from "next/server"
import { z } from "zod"
import type { Address } from "@/lib/types"
import { requireUser } from "@/lib/auth-guard"
import { getShopDeliveryCountries, isCountryDeliverable, normalizeCountryCode } from "@/lib/services/delivery-countries.service"
import { addUserAddress, deleteUserAddress, getUserAddresses, updateUserAddress } from "@/lib/services/addresses.service"

const createSchema = z.object({
  label: z.string().min(1),
  name: z.string().min(1),
  street: z.string().min(1),
  city: z.string().min(1),
  state: z.string().optional().default(""),
  zip: z.string().min(1),
  country: z.string().min(1),
  phone: z.string().min(1),
  isDefault: z.boolean().default(false),
})

const updateSchema = createSchema.extend({
  id: z.string().uuid(),
})

const deleteSchema = z.object({
  id: z.string().uuid(),
})

export async function GET() {
  const { user, error } = await requireUser()
  if (error || !user) return error

  const addresses = await getUserAddresses(user.id)
  return NextResponse.json({ addresses })
}

export async function POST(request: Request) {
  const { user, error } = await requireUser()
  if (error || !user) return error

  try {
    const body = createSchema.parse(await request.json())
    const allowedCountries = await getShopDeliveryCountries()
    const countryCode = normalizeCountryCode(body.country)
    if (!isCountryDeliverable(countryCode, allowedCountries)) {
      return NextResponse.json({ error: "This country is not available for delivery." }, { status: 400 })
    }

    await addUserAddress(user.id, { ...body, country: countryCode })
    return NextResponse.json({ ok: true })
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: "Invalid request", details: err.flatten() }, { status: 400 })
    }

    return NextResponse.json({ error: "Failed to save address" }, { status: 500 })
  }
}

export async function PATCH(request: Request) {
  const { user, error } = await requireUser()
  if (error || !user) return error

  try {
    const body = updateSchema.parse(await request.json())
    const allowedCountries = await getShopDeliveryCountries()
    const countryCode = normalizeCountryCode(body.country)
    if (!isCountryDeliverable(countryCode, allowedCountries)) {
      return NextResponse.json({ error: "This country is not available for delivery." }, { status: 400 })
    }

    const address: Address = {
      id: body.id,
      label: body.label,
      name: body.name,
      street: body.street,
      city: body.city,
      state: body.state,
      zip: body.zip,
      country: countryCode,
      phone: body.phone,
      isDefault: body.isDefault,
    }

    await updateUserAddress(user.id, address)
    return NextResponse.json({ ok: true })
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: "Invalid request", details: err.flatten() }, { status: 400 })
    }

    return NextResponse.json({ error: "Failed to update address" }, { status: 500 })
  }
}

export async function DELETE(request: Request) {
  const { user, error } = await requireUser()
  if (error || !user) return error

  try {
    const body = deleteSchema.parse(await request.json())
    await deleteUserAddress(user.id, body.id)
    return NextResponse.json({ ok: true })
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: "Invalid request", details: err.flatten() }, { status: 400 })
    }

    return NextResponse.json({ error: "Failed to delete address" }, { status: 500 })
  }
}
