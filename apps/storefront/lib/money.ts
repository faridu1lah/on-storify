import type { SiteLanguage } from "@/i18n/config"

type StoreCurrency = "EUR" | "USD"

export function formatPrice(price: number | string, currency: StoreCurrency, locale: SiteLanguage): string {
  const amount = typeof price === "number" ? price : Number(price)
  const value = Number.isFinite(amount) ? amount : 0
  return new Intl.NumberFormat(locale === "nl" ? "nl-NL" : "en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(value)
}
