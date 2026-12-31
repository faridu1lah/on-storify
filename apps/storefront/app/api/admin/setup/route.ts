import { inSetup, onboarding } from "@/lib/onboarding"
import { normalizeShopOrigin } from "@/lib/shop-origin"
import { setupRateSchema } from "@/lib/setup-shipping"
import { NextResponse } from "next/server"
import { z } from "zod"
import { requireRole } from "@/lib/auth-guard"
import { revalidateStorefront } from "@/lib/revalidate-storefront"
import { SUPPORTED_LANGUAGES } from "@/i18n/config"
import { getCompanySettings } from "@/lib/services/company.service"
import { completeSetupWizard, getSetupWizardData } from "@/lib/services/shop-setup.service"

const setupSchema = z.object({
  publicUrl: z.string().transform(normalizeShopOrigin).pipe(z.string().min(1, "Invalid shop URL")),
  contactEmail: z.email().optional(),
  orderNotificationEmail: z.email().optional(),
  name: z.string().trim().min(1),
  description: z.string().trim().min(1),
  currency: z.enum(["EUR", "USD"]),
  defaultLanguage: z.enum(SUPPORTED_LANGUAGES),
  cartBehavior: z.enum(["drawer", "page"]),
  paymentMethods: z.array(z.enum(["cod", "mollie"])).min(1),
  deliveryCountries: z.array(z.string().regex(/^[A-Z]{2}$/)).min(1),
  shippingRates: z.array(setupRateSchema),
  logoImageId: z.string().uuid().nullable().optional(),
  faviconImageId: z.string().uuid().nullable().optional(),
  primaryColor: z.string().regex(/^#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})$/),
  accentColor: z.string().regex(/^#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})$/),
  backgroundColor: z.string().regex(/^#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})$/),
  homePageId: z.string().uuid(),
  headerMenuItems: z
    .array(
      z.object({
        id: z.string().optional(),
        label: z.string().trim().min(1),
        href: z.string().trim().min(1),
      }),
    )
    .min(1),
  footerSections: z
    .array(
      z.object({
        id: z.string().optional(),
        label: z.string().trim().min(1),
        href: z.string().trim().default(""),
        links: z
          .array(
            z.object({
              id: z.string().optional(),
              label: z.string().trim().min(1),
              href: z.string().trim().min(1),
            }),
          )
          .min(1),
      }),
    )
    .min(1),
})

export async function GET() {
  const { error } = await requireRole("admin")
  if (error) return error

  const data = await getSetupWizardData()
  if (await inSetup()) return NextResponse.json({ ...data, ...(await onboarding("read")) })
  return NextResponse.json(data)
}

export async function PATCH(request: Request) {
  const { user, error } = await requireRole("admin")
  if (error || !user) return error

  try {
    const payload = setupSchema.parse(await request.json())
    const managed = await inSetup()
    if (managed) {
      await onboarding("read")
      if (!payload.contactEmail || !payload.orderNotificationEmail)
        return NextResponse.json({ error: "Vul beide e-mailadressen in." }, { status: 400 })
    }
    const current = await getCompanySettings()

    const status = await completeSetupWizard({
      adminUserId: user.id,
      shippingRates: payload.shippingRates,
      homePageId: payload.homePageId,
      headerMenuItems: payload.headerMenuItems,
      footerSections: payload.footerSections,
      settings: {
        ...current,
        contactEmail: payload.contactEmail ?? current.contactEmail,
        orderNotificationEmail: payload.orderNotificationEmail ?? current.orderNotificationEmail,
        publicUrl: managed ? current.publicUrl : payload.publicUrl,
        name: payload.name,
        description: payload.description,
        currency: payload.currency,
        defaultLanguage: payload.defaultLanguage,
        cartBehavior: payload.cartBehavior,
        paymentMethods: payload.paymentMethods,
        deliveryCountries: payload.deliveryCountries,
        logoImageId: payload.logoImageId ?? null,
        faviconImageId: payload.faviconImageId ?? null,
        primaryColor: payload.primaryColor,
        accentColor: payload.accentColor,
        backgroundColor: payload.backgroundColor,
      },
    })
    if (managed) await onboarding("save", { draft: { completed: true } })
    await revalidateStorefront()
    return NextResponse.json({ ok: true, status })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: error.issues[0]?.message || "Invalid setup payload" },
        { status: 400 },
      )
    }

    return NextResponse.json({ error: "Failed to save setup" }, { status: 500 })
  }
}
