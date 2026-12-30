import en from "@/i18n/locales/en.json"
import type { SiteLanguage } from "@/i18n/config"

declare module "next-intl" {
  interface AppConfig {
    Locale: SiteLanguage
    Messages: typeof en
  }
}
