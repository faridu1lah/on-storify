import { normalizeShopOrigin, trustedOrigin } from "./shop-origin"
import "server-only"
import { getCompanySettings } from "@/lib/services/company.service"

export async function getPublicAppUrl() {
  const { publicUrl } = await getCompanySettings()
  if (!publicUrl || normalizeShopOrigin(publicUrl) !== publicUrl)
    throw new Error("Set the shop URL in Admin > Settings")
  return publicUrl
}

// Keep setup pages renderable before the first administrator confirms the domain.
export function siteOrigin(settings: { publicUrl: string }) {
  const origin = normalizeShopOrigin(settings.publicUrl)
  if (!origin && process.env.PLATFORM_DATABASE_READ_URL) throw Error("Missing registered domain")
  return origin || "http://localhost:3000"
}

export async function getSiteUrl() {
  return siteOrigin(await getCompanySettings())
}

export async function paymentCallback(base: string) {
  if (!process.env.PLATFORM_DATABASE_READ_URL) return base + "/api/mollie/webhook"
  const { tenantId } = await import("./db")
  const url = new URL(
    "/api/mollie/webhook",
    trustedOrigin("hooks." + (process.env.PLATFORM_DOMAIN || "localhost")),
  )
  url.searchParams.set("tenant", await tenantId())
  return url.href
}
