"use client"

import { useEffect } from "react"
import { persistStoreCartBehavior } from "@/lib/cart-behavior"
import { getPublicCompanySettings, invalidatePublicCompanySettingsCache } from "@/lib/public-company-client"
import type { SiteLanguage } from "@/i18n/config"
import { useStoreSettings } from "@/lib/store-settings-context"

type PublicSettings = {
  primaryColor: string
  accentColor: string
  backgroundColor: string
  defaultLanguage?: SiteLanguage
  currency?: "EUR" | "USD"
  cartBehavior?: "drawer" | "page"
  faviconUrl?: string | null
}

export function SiteSettingsLoader() {
  const { updateStoreSettings } = useStoreSettings()

  useEffect(() => {
    async function applySettings(forceRefresh = false) {
      const settings = (await getPublicCompanySettings(forceRefresh)) as PublicSettings | null
      if (!settings) return

      const root = document.documentElement
      root.style.setProperty("--primary", settings.primaryColor)
      root.style.setProperty("--ring", settings.primaryColor)
      root.style.setProperty("--chart-1", settings.primaryColor)
      root.style.setProperty("--sidebar-primary", settings.primaryColor)
      root.style.setProperty("--accent", settings.accentColor)
      root.style.setProperty("--chart-2", settings.accentColor)
      root.style.setProperty("--background", settings.backgroundColor)
      root.lang = settings.defaultLanguage || "en"
      root.dataset.storeLanguage = settings.defaultLanguage || "en"
      root.dataset.storeCurrency = settings.currency || "EUR"
      updateStoreSettings({
        currency: settings.currency || "EUR",
        language: settings.defaultLanguage || "en",
      })
      persistStoreCartBehavior(settings.cartBehavior || "drawer")
      window.dispatchEvent(new Event("cart-behavior-changed"))

      if (settings.faviconUrl) {
        const href = `/api/favicon?v=${encodeURIComponent(settings.faviconUrl)}`
        const ensureIconLink = (rel: string) => {
          const selector = `link[rel="${rel}"]`
          const existing = document.head.querySelector(selector) as HTMLLinkElement | null
          if (existing) {
            existing.href = href
            return
          }
          const link = document.createElement("link")
          link.rel = rel
          link.href = href
          document.head.appendChild(link)
        }
        ensureIconLink("icon")
        ensureIconLink("apple-touch-icon")
      }
    }

    void applySettings()

    function handleCompanySettingsChanged() {
      invalidatePublicCompanySettingsCache()
      void applySettings(true)
    }

    window.addEventListener("company-settings-changed", handleCompanySettingsChanged)
    return () => window.removeEventListener("company-settings-changed", handleCompanySettingsChanged)
  }, [updateStoreSettings])

  return null
}
