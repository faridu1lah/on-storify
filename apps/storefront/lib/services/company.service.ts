import "server-only"

import { legacyShopOrigin, normalizeShopOrigin } from "@/lib/shop-origin"
import { cache } from "react"
import { query, primaryShopOrigin } from "@/lib/db"
import { normalizeSiteLanguage, type SiteLanguage } from "@/i18n/config"
import { DEFAULT_DELIVERY_COUNTRIES, normalizeCountryCode } from "@/lib/services/delivery-countries.service"
import { getUploadedImageVersions } from "@/lib/services/uploads.service"
import { toVersionedPublicImageUrl } from "@/lib/services/shared/image-refs"

type CompanyRow = {
  id?: string
  public_url: string | null
  name: string
  description: string
  currency: "EUR" | "USD"
  default_language: SiteLanguage
  products_per_row: number
  cart_behavior: "drawer" | "page"
  payment_methods: string[] | null
  delivery_countries: string[] | null
  logo_image_id: string | null
  favicon_image_id: string | null
  social_links: {
    instagram?: string
    facebook?: string
    tiktok?: string
    pinterest?: string
  } | null
  contact_email: string
  order_notification_email: string
  contact_phone: string
  contact_address: string
  contact_hours: string
  primary_color: string
  accent_color: string
  background_color: string
}

export type CompanySettingsInput = {
  publicUrl?: string
  name: string
  description: string
  currency: "EUR" | "USD"
  defaultLanguage: SiteLanguage
  productsPerRow?: 3 | 4 | 5
  cartBehavior: "drawer" | "page"
  paymentMethods: ("cod" | "mollie")[]
  deliveryCountries: string[]
  logoImageId?: string | null
  faviconImageId?: string | null
  socialLinks?: {
    instagram?: string
    facebook?: string
    tiktok?: string
    pinterest?: string
  }
  contactEmail?: string
  orderNotificationEmail?: string
  contactPhone?: string
  contactAddress?: string
  contactHours?: string
  primaryColor: string
  accentColor: string
  backgroundColor: string
}

export type CompanySettings = {
  publicUrl: string
  name: string
  description: string
  currency: "EUR" | "USD"
  defaultLanguage: SiteLanguage
  productsPerRow: 3 | 4 | 5
  cartBehavior: "drawer" | "page"
  paymentMethods: ("cod" | "mollie")[]
  deliveryCountries: string[]
  logoImageId: string | null
  logoUrl: string | null
  faviconImageId: string | null
  faviconUrl: string | null
  socialLinks: {
    instagram: string
    facebook: string
    tiktok: string
    pinterest: string
  }
  contactEmail: string
  orderNotificationEmail: string
  contactPhone: string
  contactAddress: string
  contactHours: string
  primaryColor: string
  accentColor: string
  backgroundColor: string
}

export function getDefaultCompanySettings(): CompanySettings {
  return {
    publicUrl: legacyShopOrigin(process.env),
    name: "New Shop",
    description: "Configure your shop details, branding, and homepage in the setup wizard.",
    currency: "EUR",
    defaultLanguage: "en",
    productsPerRow: 3,
    cartBehavior: "drawer",
    paymentMethods: ["cod"],
    deliveryCountries: [...DEFAULT_DELIVERY_COUNTRIES],
    logoImageId: null,
    logoUrl: null,
    faviconImageId: null,
    faviconUrl: null,
    socialLinks: {
      instagram: "",
      facebook: "",
      tiktok: "",
      pinterest: "",
    },
    contactEmail: "",
    orderNotificationEmail: "",
    contactPhone: "",
    contactAddress: "",
    contactHours: "",
    primaryColor: "#771b34",
    accentColor: "#c9a96e",
    backgroundColor: "#faf8f5",
  }
}

async function getCompanySettingsRow(): Promise<CompanyRow | null> {
  const result = await query<CompanyRow & { id: string }>(
    `SELECT id, to_jsonb(company)->>'public_url' AS public_url, name, description, currency, default_language, products_per_row, cart_behavior, payment_methods, delivery_countries, logo_image_id, favicon_image_id, social_links, contact_email, order_notification_email, contact_phone, contact_address, contact_hours, primary_color, accent_color, background_color
     FROM company
     ORDER BY updated_at DESC
     LIMIT 1`
  )

  return result.rows[0] ?? null
}

async function getCompanySettingsUncached(): Promise<CompanySettings> {
  const row = await getCompanySettingsRow()
  if (!row) {
    const defaults = getDefaultCompanySettings()
    if (process.env.PLATFORM_DATABASE_READ_URL) defaults.publicUrl = await primaryShopOrigin()
    return defaults
  }

  const paymentMethods: ("cod" | "mollie")[] =
    Array.isArray(row.payment_methods) && row.payment_methods.length > 0
      ? row.payment_methods.filter((method): method is "cod" | "mollie" => method === "cod" || method === "mollie")
      : ["cod"]

  const versions = await getUploadedImageVersions([row.logo_image_id ?? "", row.favicon_image_id ?? ""])
  const settings: CompanySettings = {
    publicUrl: process.env.PLATFORM_DATABASE_READ_URL
      ? await primaryShopOrigin()
      : normalizeShopOrigin(row.public_url) || legacyShopOrigin(process.env),
    name: row.name,
    description: row.description,
    currency: row.currency,
    defaultLanguage: normalizeSiteLanguage(row.default_language),
    productsPerRow: row.products_per_row === 4 || row.products_per_row === 5 ? row.products_per_row : 3,
    cartBehavior: row.cart_behavior === "page" ? "page" : "drawer",
    paymentMethods: paymentMethods.length > 0 ? paymentMethods : ["cod"],
    deliveryCountries:
      Array.isArray(row.delivery_countries) && row.delivery_countries.length > 0
        ? row.delivery_countries
        : [...DEFAULT_DELIVERY_COUNTRIES],
    logoImageId: row.logo_image_id,
    logoUrl: row.logo_image_id ? toVersionedPublicImageUrl(`/api/uploads/${row.logo_image_id}?original=1`, versions.get(row.logo_image_id.toLowerCase())) : null,
    faviconImageId: row.favicon_image_id,
    faviconUrl: row.favicon_image_id ? toVersionedPublicImageUrl(row.favicon_image_id, versions.get(row.favicon_image_id.toLowerCase())) : null,
    socialLinks: {
      instagram: row.social_links?.instagram ?? "",
      facebook: row.social_links?.facebook ?? "",
      tiktok: row.social_links?.tiktok ?? "",
      pinterest: row.social_links?.pinterest ?? "",
    },
    contactEmail: row.contact_email ?? "",
    orderNotificationEmail: row.order_notification_email ?? "",
    contactPhone: row.contact_phone ?? "",
    contactAddress: row.contact_address ?? "",
    contactHours: row.contact_hours ?? "",
    primaryColor: row.primary_color,
    accentColor: row.accent_color,
    backgroundColor: row.background_color,
  }
  return settings
}

const getCompanySettingsCached = cache(getCompanySettingsUncached)

export async function getCompanySettings(options?: { fresh?: boolean }): Promise<CompanySettings> {
  return options?.fresh ? getCompanySettingsUncached() : getCompanySettingsCached()
}

export async function saveCompanySettings(input: CompanySettingsInput): Promise<void> {
  const paymentMethods = Array.from(new Set(input.paymentMethods))
  const deliveryCountries = Array.from(
    new Set(
      input.deliveryCountries
        .map((value) => normalizeCountryCode(value))
        .filter((value) => /^[A-Z]{2}$/.test(value))
    )
  )

  const existing = await getCompanySettingsRow()
  const socialLinks = JSON.stringify({
    instagram: input.socialLinks?.instagram || "",
    facebook: input.socialLinks?.facebook || "",
    tiktok: input.socialLinks?.tiktok || "",
    pinterest: input.socialLinks?.pinterest || "",
  })

  if (existing?.id) {
    await query(
      `UPDATE company
       SET name = $2,
           description = $3,
           currency = $4,
           default_language = $5,
           products_per_row = $6,
           cart_behavior = $7,
           payment_methods = $8::text[],
           delivery_countries = $9::text[],
           logo_image_id = $10,
           favicon_image_id = $11,
           social_links = $12::jsonb,
           contact_email = $13,
           order_notification_email = $14,
           contact_phone = $15,
           contact_address = $16,
           contact_hours = $17,
           primary_color = $18,
           accent_color = $19,
           background_color = $20,
           public_url = COALESCE($21, public_url),
           updated_at = NOW()
       WHERE id = $1`,
      [
        existing.id,
        input.name,
        input.description,
        input.currency,
        input.defaultLanguage,
        input.productsPerRow ?? 3,
        input.cartBehavior,
        paymentMethods,
        deliveryCountries,
        input.logoImageId ?? null,
        input.faviconImageId ?? null,
        socialLinks,
        input.contactEmail || "",
        input.orderNotificationEmail || "",
        input.contactPhone || "",
        input.contactAddress || "",
        input.contactHours || "",
        input.primaryColor,
        input.accentColor,
        input.backgroundColor,
        process.env.PLATFORM_DATABASE_READ_URL ? null : input.publicUrl ?? null,
      ]
    )
    return
  }

  await query(
    `INSERT INTO company (name, description, currency, default_language, products_per_row, cart_behavior, payment_methods, delivery_countries, logo_image_id, favicon_image_id, social_links, contact_email, order_notification_email, contact_phone, contact_address, contact_hours, primary_color, accent_color, background_color, public_url)
     VALUES ($1, $2, $3, $4, $5, $6, $7::text[], $8::text[], $9, $10, $11::jsonb, $12, $13, $14, $15, $16, $17, $18, $19, $20)`,
    [
      input.name,
      input.description,
      input.currency,
      input.defaultLanguage,
      input.productsPerRow ?? 3,
      input.cartBehavior,
      paymentMethods,
      deliveryCountries,
      input.logoImageId ?? null,
      input.faviconImageId ?? null,
      socialLinks,
      input.contactEmail || "",
      input.orderNotificationEmail || "",
      input.contactPhone || "",
      input.contactAddress || "",
      input.contactHours || "",
      input.primaryColor,
      input.accentColor,
      input.backgroundColor,
      process.env.PLATFORM_DATABASE_READ_URL ? null : input.publicUrl ?? null,
    ]
  )
}
