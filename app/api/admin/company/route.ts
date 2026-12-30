import { normalizeShopOrigin } from "@/lib/shop-origin"
import { revalidatePath, revalidateTag } from "next/cache"
import { NextResponse } from "next/server"
import { z } from "zod"
import { requireScope } from "@/lib/auth-guard"
import { DEFAULT_DELIVERY_COUNTRIES, normalizeCountryCode } from "@/lib/services/delivery-countries.service"
import { SUPPORTED_LANGUAGES } from "@/i18n/config"
import { getCompanySettings, saveCompanySettings } from "@/lib/services/company.service"

const hexColor = z.string().regex(/^#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})$/, "Invalid color")
const socialUrl = z.union([z.string().url(), z.literal("")]).optional().default("")

const settingsSchema = z.object({
  publicUrl: z.string().transform(normalizeShopOrigin).pipe(z.string().min(1, "Invalid shop URL")).optional(),
  name: z.string().min(1),
  description: z.string().min(1),
  currency: z.enum(["EUR", "USD"]),
  defaultLanguage: z.enum(SUPPORTED_LANGUAGES),
  productsPerRow: z.union([z.literal(3), z.literal(4), z.literal(5)]),
  cartBehavior: z.enum(["drawer", "page"]),
  paymentMethods: z.array(z.enum(["cod", "mollie"])).min(1).max(2),
  deliveryCountries: z.array(z.string().trim().min(2)).min(1).max(20),
  logoImageId: z.string().uuid().nullable().optional(),
  faviconImageId: z.string().uuid().nullable().optional(),
  socialLinks: z
    .object({
      instagram: socialUrl,
      facebook: socialUrl,
      tiktok: socialUrl,
      pinterest: socialUrl,
    })
    .prefault({}),
  contactEmail: z.union([z.string().email(), z.literal("")]),
  orderNotificationEmail: z.union([z.string().email(), z.literal("")]),
  contactPhone: z.string().max(100).optional().default(""),
  contactAddress: z.string().max(500).optional().default(""),
  contactHours: z.string().max(500).optional().default(""),
  primaryColor: hexColor,
  accentColor: hexColor,
  backgroundColor: hexColor,
})

function revalidateCompanyRoutes() {
  const paths = ["/", "/shop", "/contact", "/about", "/shipping-info", "/returns-exchanges", "/size-guide", "/privacy-policy", "/terms-of-service", "/sitemap.xml"]

  for (const path of paths) {
    revalidatePath(path)
  }
}

export async function GET() {
  const { error } = await requireScope("settings.read")
  if (error) return error

  try {
    const settings = await getCompanySettings({ fresh: true })
    return NextResponse.json({ settings })
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Company settings not configured" }, { status: 500 })
  }
}

export async function PATCH(request: Request) {
  const { user, error } = await requireScope("settings.write")
  if (error) return error

  try {
    const payload = settingsSchema.parse(await request.json())
    if (payload.publicUrl && user?.role !== "admin") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }
    const paymentMethods = Array.from(new Set(payload.paymentMethods))
    const deliveryCountries = Array.from(
      new Set(
        payload.deliveryCountries
          .map((value) => normalizeCountryCode(value))
          .filter((value) => /^[A-Z]{2}$/.test(value))
      )
    )
    if (deliveryCountries.length === 0) {
      return NextResponse.json({ error: "Select at least one delivery country." }, { status: 400 })
    }
    if (paymentMethods.length === 0) {
      return NextResponse.json({ error: "Select at least one payment method." }, { status: 400 })
    }
    await saveCompanySettings({
      ...payload,
      paymentMethods,
      deliveryCountries,
    })
    revalidateTag("company-settings", { expire: 0 })
    revalidatePath("/", "layout")
    revalidatePath("/robots.txt")
    revalidatePath("/llms.txt")
    revalidatePath("/sitemap/[name]", "page")
    revalidateCompanyRoutes()

    return NextResponse.json({ ok: true })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues[0]?.message || "Invalid request payload" }, { status: 400 })
    }
    return NextResponse.json({ error: "Invalid request" }, { status: 400 })
  }
}
