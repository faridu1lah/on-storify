import en from "@/i18n/locales/en.json"
import nl from "@/i18n/locales/nl.json"

export const SUPPORTED_LANGUAGES = ["en", "nl"] as const

export type SiteLanguage = (typeof SUPPORTED_LANGUAGES)[number]

export function normalizeSiteLanguage(value: string | null | undefined): SiteLanguage {
  return value === "nl" ? "nl" : "en"
}

export function getMessagesForLocale(locale: SiteLanguage) {
  return locale === "nl" ? nl : en
}
