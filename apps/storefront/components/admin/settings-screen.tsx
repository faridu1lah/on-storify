"use client"

import { useSession } from "@/lib/session-context"
import { useShopUrl } from "@/components/admin/shop-url-field"
import { useState } from "react"
import { useRouter } from "next/navigation"
import { AdminSettingsTab } from "@/components/admin/tabs/settings-tab"
import { persistStoreCartBehavior } from "@/lib/cart-behavior"
import type { SiteLanguage } from "@/i18n/config"
import { useTranslations } from "next-intl"

type ShopSettings = {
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

function extractUploadId(url: string): string | null {
  const match = url.match(/^\/api\/uploads\/([0-9a-f-]{36})$/i)
  return match?.[1] ?? null
}

export function AdminSettingsScreen({ initialSettings, setupProgress, managedDomains=false }: { managedDomains?:boolean; initialSettings: ShopSettings; setupProgress: number }) {
  const ta = useTranslations("admin")
  const router = useRouter()
  const { user } = useSession()
  const canEditUrl = !managedDomains && user?.role === "admin"
  const shopUrl = useShopUrl(initialSettings.publicUrl)
  const [shopSettings, setShopSettings] = useState(initialSettings)
  const [settingsSaving, setSettingsSaving] = useState(false)
  const [settingsUploadingLogo, setSettingsUploadingLogo] = useState(false)
  const [settingsMessage, setSettingsMessage] = useState("")

  async function handleShopLogoUpload(file: File) {
    setSettingsUploadingLogo(true)
    setSettingsMessage("")

    const body = new FormData()
    body.append("file", file)
    body.append("name", `${shopSettings.name || "shop"}-logo`)

    const response = await fetch("/api/admin/uploads", { method: "POST", body }).catch(() => null)
    setSettingsUploadingLogo(false)

    if (!response?.ok) {
      setSettingsMessage(ta("logoUploadFailed"))
      return
    }

    const data = (await response.json().catch(() => null)) as { url?: string } | null
    if (!data?.url) {
      setSettingsMessage(ta("logoUploadFailed"))
      return
    }

    setShopSettings((prev) => ({
      ...prev,
      logoUrl: data.url ?? null,
      logoImageId: data.url ? extractUploadId(data.url) : null,
    }))
  }

  async function handleShopFaviconUpload(file: File) {
    setSettingsUploadingLogo(true)
    setSettingsMessage("")

    const body = new FormData()
    body.append("file", file)
    body.append("name", `${shopSettings.name || "shop"}-favicon`)

    const response = await fetch("/api/admin/uploads", { method: "POST", body }).catch(() => null)
    setSettingsUploadingLogo(false)

    if (!response?.ok) {
      setSettingsMessage(ta("faviconUploadFailed"))
      return
    }

    const data = (await response.json().catch(() => null)) as { url?: string } | null
    if (!data?.url) {
      setSettingsMessage(ta("faviconUploadFailed"))
      return
    }

    setShopSettings((prev) => ({
      ...prev,
      faviconUrl: data.url ?? null,
      faviconImageId: data.url ? extractUploadId(data.url) : null,
    }))
  }

  async function saveShopSettings() {
    if (canEditUrl && !shopUrl.origin) return setSettingsMessage(ta("invalidUrl"))
    if (canEditUrl && !shopUrl.confirm()) return
    setSettingsSaving(true)
    setSettingsMessage("")

    const response = await fetch("/api/admin/company", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        publicUrl: canEditUrl ? shopUrl.origin : undefined,
        name: shopSettings.name,
        description: shopSettings.description,
        currency: shopSettings.currency,
        defaultLanguage: shopSettings.defaultLanguage,
        productsPerRow: shopSettings.productsPerRow,
        cartBehavior: shopSettings.cartBehavior,
        paymentMethods: shopSettings.paymentMethods,
        deliveryCountries: shopSettings.deliveryCountries,
        logoImageId: shopSettings.logoImageId,
        faviconImageId: shopSettings.faviconImageId,
        socialLinks: shopSettings.socialLinks,
        contactEmail: shopSettings.contactEmail,
        orderNotificationEmail: shopSettings.orderNotificationEmail,
        contactPhone: shopSettings.contactPhone,
        contactAddress: shopSettings.contactAddress,
        contactHours: shopSettings.contactHours,
        primaryColor: shopSettings.primaryColor,
        accentColor: shopSettings.accentColor,
        backgroundColor: shopSettings.backgroundColor,
      }),
    }).catch(() => null)

    setSettingsSaving(false)
    if (!response?.ok) {
      setSettingsMessage(ta("settingsSaveFailed"))
      return
    }

    setSettingsMessage(ta("settingsSaved"))
    persistStoreCartBehavior(shopSettings.cartBehavior)
    window.dispatchEvent(new Event("company-settings-changed"))
    window.dispatchEvent(new Event("cart-behavior-changed"))
    router.refresh()
  }

  return (
    <AdminSettingsTab
      shopUrlField={canEditUrl ? shopUrl.field : null}
      shopSettings={shopSettings}
      setupProgress={setupProgress}
      setShopSettings={(updater) => setShopSettings(updater)}
      settingsSaving={settingsSaving}
      settingsUploadingLogo={settingsUploadingLogo}
      settingsMessage={settingsMessage}
      saveShopSettings={() => void saveShopSettings()}
      onShopLogoUpload={(file) => void handleShopLogoUpload(file)}
      onShopFaviconUpload={(file) => void handleShopFaviconUpload(file)}
    />
  )
}
