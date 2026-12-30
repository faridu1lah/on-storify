import { getRequestConfig } from "next-intl/server"
import { getMessagesForLocale, normalizeSiteLanguage } from "@/i18n/config"
import { getCompanySettings } from "@/lib/services/company.service"

export default getRequestConfig(async () => {
  const settings = await getCompanySettings()
  const locale = normalizeSiteLanguage(settings.defaultLanguage)

  return {
    locale,
    now: new Date(),
    timeZone: "Europe/Amsterdam",
    messages: getMessagesForLocale(locale),
  }
})
