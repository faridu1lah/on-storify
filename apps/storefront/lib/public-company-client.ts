import type { SiteLanguage } from "@/i18n/config"

export type PublicCompanySettings = {
  name: string
  description: string
  defaultLanguage?: SiteLanguage
  productsPerRow?: 3 | 4 | 5
  deliveryCountries?: string[]
  logoUrl?: string | null
  socialLinks?: {
    instagram?: string
    facebook?: string
    tiktok?: string
    pinterest?: string
  }
  primaryColor: string
  accentColor: string
  backgroundColor: string
  currency?: "EUR" | "USD"
  cartBehavior?: "drawer" | "page"
  faviconUrl?: string | null
}

let cachedSettings: PublicCompanySettings | null = null
let inFlightSettings: Promise<PublicCompanySettings | null> | null = null

export async function getPublicCompanySettings(forceRefresh = false): Promise<PublicCompanySettings | null> {
  if (!forceRefresh && cachedSettings) return cachedSettings
  if (!forceRefresh && inFlightSettings) return inFlightSettings

  inFlightSettings = (async () => {
    const response = await fetch("/api/company", { cache: "no-store" }).catch(() => null)
    if (!response?.ok) return null

    const data = (await response.json().catch(() => null)) as { settings?: PublicCompanySettings } | null
    cachedSettings = data?.settings ?? null
    return cachedSettings
  })()

  const result = await inFlightSettings
  inFlightSettings = null
  return result
}

export function invalidatePublicCompanySettingsCache() {
  cachedSettings = null
  inFlightSettings = null
}
