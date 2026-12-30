import ShopImage from "next/image"
import Image from "next/image"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { useTranslations } from "next-intl"
import type { SiteLanguage } from "@/i18n/config"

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

type Props = {
  shopUrlField: React.ReactNode
  shopSettings: ShopSettings
  setupProgress: number
  setShopSettings: (updater: (prev: ShopSettings) => ShopSettings) => void
  settingsSaving: boolean
  settingsUploadingLogo: boolean
  settingsMessage: string
  saveShopSettings: () => void
  onShopLogoUpload: (file: File) => void
  onShopFaviconUpload: (file: File) => void
}

export function AdminSettingsTab({
  shopUrlField,
  shopSettings,
  setupProgress,
  setShopSettings,
  settingsSaving,
  settingsUploadingLogo,
  settingsMessage,
  saveShopSettings,
  onShopLogoUpload,
  onShopFaviconUpload,
}: Props) {
  const t = useTranslations()
  const ta = useTranslations("admin")

  return (
    <div className="-m-4 min-h-[calc(100%+2rem)] bg-card p-3 pb-24 sm:-m-6 sm:min-h-[calc(100%+3rem)] sm:p-4 sm:pb-24 lg:-m-8 lg:min-h-[calc(100%+4rem)] lg:p-5">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-3">
          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground">{ta("shopName")}</label>
            <div className="flex">
              <input
                className="h-10 min-w-0 flex-1 rounded-l-md border border-r-0 border-border px-3"
                value={shopSettings.name}
                onChange={(e) => setShopSettings((prev) => ({ ...prev, name: e.target.value }))}
              />
              <Button asChild variant="outline" className="h-10 rounded-l-none">
                <Link href="/admin/setup">{ta("setup")} · {setupProgress}%</Link>
              </Button>
            </div>
          </div>

          {shopUrlField}
          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground">{ta("shopDescription")}</label>
            <textarea
              className="min-h-24 w-full rounded-md border border-border px-3 py-2"
              value={shopSettings.description}
              onChange={(e) => setShopSettings((prev) => ({ ...prev, description: e.target.value }))}
            />
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-muted-foreground">{ta("contactDetails")}</p>
            <input
              className="h-10 w-full rounded-md border border-border px-3 text-sm"
              placeholder={ta("contactEmail")}
              value={shopSettings.contactEmail}
              onChange={(e) => setShopSettings((prev) => ({ ...prev, contactEmail: e.target.value }))}
            />
            <input
              className="h-10 w-full rounded-md border border-border px-3 text-sm"
              placeholder={ta("orderNotificationEmail")}
              value={shopSettings.orderNotificationEmail}
              onChange={(e) => setShopSettings((prev) => ({ ...prev, orderNotificationEmail: e.target.value }))}
            />
            <input
              className="h-10 w-full rounded-md border border-border px-3 text-sm"
              placeholder={ta("phoneNumber")}
              value={shopSettings.contactPhone}
              onChange={(e) => setShopSettings((prev) => ({ ...prev, contactPhone: e.target.value }))}
            />
            <textarea
              className="min-h-20 w-full rounded-md border border-border px-3 py-2 text-sm"
              placeholder={ta("address")}
              value={shopSettings.contactAddress}
              onChange={(e) => setShopSettings((prev) => ({ ...prev, contactAddress: e.target.value }))}
            />
            <textarea
              className="min-h-20 w-full rounded-md border border-border px-3 py-2 text-sm"
              placeholder={ta("openingHours")}
              value={shopSettings.contactHours}
              onChange={(e) => setShopSettings((prev) => ({ ...prev, contactHours: e.target.value }))}
            />
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-muted-foreground">{ta("socialLinks")}</p>
            <input
              className="h-10 w-full rounded-md border border-border px-3 text-sm"
              placeholder="Instagram URL"
              value={shopSettings.socialLinks.instagram}
              onChange={(e) =>
                setShopSettings((prev) => ({
                  ...prev,
                  socialLinks: { ...prev.socialLinks, instagram: e.target.value },
                }))
              }
            />
            <input
              className="h-10 w-full rounded-md border border-border px-3 text-sm"
              placeholder="Facebook URL"
              value={shopSettings.socialLinks.facebook}
              onChange={(e) =>
                setShopSettings((prev) => ({
                  ...prev,
                  socialLinks: { ...prev.socialLinks, facebook: e.target.value },
                }))
              }
            />
            <input
              className="h-10 w-full rounded-md border border-border px-3 text-sm"
              placeholder="TikTok URL"
              value={shopSettings.socialLinks.tiktok}
              onChange={(e) =>
                setShopSettings((prev) => ({
                  ...prev,
                  socialLinks: { ...prev.socialLinks, tiktok: e.target.value },
                }))
              }
            />
            <input
              className="h-10 w-full rounded-md border border-border px-3 text-sm"
              placeholder="Pinterest URL"
              value={shopSettings.socialLinks.pinterest}
              onChange={(e) =>
                setShopSettings((prev) => ({
                  ...prev,
                  socialLinks: { ...prev.socialLinks, pinterest: e.target.value },
                }))
              }
            />
          </div>

          <div className="hidden gap-2 lg:flex">
            <Button type="button" onClick={saveShopSettings} disabled={settingsSaving}>
              {settingsSaving ? ta("saving") : ta("saveSettings")}
            </Button>
          </div>
          {settingsMessage ? <p className="hidden text-xs text-muted-foreground lg:block">{settingsMessage}</p> : null}
        </div>

        <aside className="space-y-3 rounded-xl border border-border p-3">
          <div className="space-y-2">
            <p className="text-xs font-medium text-muted-foreground">{ta("logo")}</p>
            <label
              htmlFor="shop-logo-upload"
              className="block cursor-pointer overflow-hidden rounded-md border border-border transition hover:border-primary hover:bg-secondary/40"
            >
              {shopSettings.logoUrl ? (
                <div className="relative h-28 w-full bg-secondary">
                  <Image src={shopSettings.logoUrl} alt={`${shopSettings.name} logo`} fill className="object-contain p-2" sizes="280px" />
                </div>
              ) : (
                <div className="flex h-28 items-center justify-center border border-dashed border-border text-xs text-muted-foreground">
                  {ta("clickToUploadLogo")}
                </div>
              )}
            </label>
            <input
              id="shop-logo-upload"
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) onShopLogoUpload(file)
              }}
            />
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-muted-foreground">{ta("favicon")}</p>
            <label
              htmlFor="shop-favicon-upload"
              className="block cursor-pointer overflow-hidden rounded-md border border-border transition hover:border-primary hover:bg-secondary/40"
            >
              {shopSettings.faviconUrl ? (
                <div className="flex h-16 items-center gap-3 bg-secondary px-3">
                  <ShopImage unoptimized width={32} height={32} src={shopSettings.faviconUrl} alt={`${shopSettings.name} favicon`} className="h-8 w-8 rounded object-contain" />
                  <span className="text-xs text-muted-foreground">{ta("clickToReplaceFavicon")}</span>
                </div>
              ) : (
                <div className="flex h-16 items-center justify-center border border-dashed border-border text-xs text-muted-foreground">
                  Click to upload favicon
                </div>
              )}
            </label>
            <input
              id="shop-favicon-upload"
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) onShopFaviconUpload(file)
              }}
            />
          </div>

          {/*<div className="space-y-3 rounded-md border border-border p-3">*/}
          <div className="grid gap-2 md:grid-cols-2">
            <div className="space-y-1">
              <label className="text-xs font-medium text-muted-foreground">{ta("currency")}</label>
              <select
                className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
                value={shopSettings.currency}
                onChange={(e) => setShopSettings((prev) => ({ ...prev, currency: e.target.value as "EUR" | "USD" }))}
              >
                <option value="EUR">Euro (€)</option>
                <option value="USD">US Dollar ($)</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-muted-foreground">{ta("cartBehavior")}</label>
              <select
                className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
                value={shopSettings.cartBehavior}
                onChange={(e) => setShopSettings((prev) => ({ ...prev, cartBehavior: e.target.value as "drawer" | "page" }))}
              >
                <option value="drawer">{ta("openSideCartDrawer")}</option>
                <option value="page">{ta("goDirectlyToCartPage")}</option>
              </select>
            </div>
            <div className="space-y-1 md:col-span-2 md:max-w-sm">
              <label className="text-xs font-medium text-muted-foreground">{t("settings.defaultLanguage")}</label>
              <select
                className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
                value={shopSettings.defaultLanguage}
                onChange={(e) => setShopSettings((prev) => ({ ...prev, defaultLanguage: e.target.value as SiteLanguage }))}
              >
                <option value="en">{t("language.en")}</option>
                <option value="nl">{t("language.nl")}</option>
              </select>
              <p className="text-xs text-muted-foreground">{t("settings.defaultLanguageHelp")}</p>
            </div>
            <div className="space-y-1 md:col-span-2 md:max-w-sm">
              <label className="text-xs font-medium text-muted-foreground">{t("settings.productsPerRow")}</label>
              <select
                className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
                value={shopSettings.productsPerRow}
                onChange={(e) => setShopSettings((prev) => ({ ...prev, productsPerRow: Number(e.target.value) as 3 | 4 | 5 }))}
              >
                <option value={3}>3</option>
                <option value={4}>4</option>
                <option value={5}>5</option>
              </select>
              <p className="text-xs text-muted-foreground">{t("settings.productsPerRowHelp")}</p>
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-medium text-muted-foreground">{ta("paymentMethods")}</label>
            <div className="flex flex-wrap gap-3 rounded-md border border-border px-3 py-2 text-sm">
              {[
                { key: "cod" as const, label: "Cash on Delivery" },
                { key: "mollie" as const, label: "Mollie" },
              ].map((method) => (
                <label key={method.key} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={shopSettings.paymentMethods.includes(method.key)}
                    onChange={(e) => {
                      setShopSettings((prev) => {
                        const next = e.target.checked
                          ? Array.from(new Set([...prev.paymentMethods, method.key]))
                          : prev.paymentMethods.filter((value) => value !== method.key)
                        if (next.length === 0) return prev
                        return { ...prev, paymentMethods: next }
                      })
                    }}
                  />
                  <span>{method.label}</span>
                </label>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">{ta("enableThePaymentMethodsCustomersCanChooseDuringCheckout")}</p>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-medium text-muted-foreground">{ta("deliveryCountries")}</label>
            <div className="flex flex-wrap gap-3 rounded-md border border-border px-3 py-2 text-sm">
              {[
                { code: "BE", label: "Belgium" },
                { code: "NL", label: "Netherlands" },
              ].map((country) => (
                <label key={country.code} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={shopSettings.deliveryCountries.includes(country.code)}
                    onChange={(e) => {
                      setShopSettings((prev) => {
                        const next = e.target.checked
                          ? Array.from(new Set([...prev.deliveryCountries, country.code]))
                          : prev.deliveryCountries.filter((code) => code !== country.code)
                        if (next.length === 0) return prev
                        return { ...prev, deliveryCountries: next }
                      })
                    }}
                  />
                  <span>{country.label}</span>
                </label>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">{ta("onlyTheseCountriesCanBeUsedForShippingAndCheckoutDelivery")}</p>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="space-y-1">
              <label className="text-xs font-medium text-muted-foreground">{ta("primary")}</label>
              <input
                type="color"
                className="h-10 w-full rounded-md border border-border p-1"
                value={shopSettings.primaryColor}
                onChange={(e) => setShopSettings((prev) => ({ ...prev, primaryColor: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-muted-foreground">{ta("accent")}</label>
              <input
                type="color"
                className="h-10 w-full rounded-md border border-border p-1"
                value={shopSettings.accentColor}
                onChange={(e) => setShopSettings((prev) => ({ ...prev, accentColor: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-muted-foreground">{ta("background")}</label>
              <input
                type="color"
                className="h-10 w-full rounded-md border border-border p-1"
                value={shopSettings.backgroundColor}
                onChange={(e) => setShopSettings((prev) => ({ ...prev, backgroundColor: e.target.value }))}
              />
            </div>
          </div>
          {/*</div>*/}


        </aside>
      </div>
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgba(0,0,0,0.08)] backdrop-blur lg:hidden">
        <div className="mx-auto flex max-w-lg items-center gap-3">
          <Button type="button" className="flex-1" onClick={saveShopSettings} disabled={settingsSaving}>
            {settingsSaving ? "Saving..." : "Save Settings"}
          </Button>
          {settingsMessage ? <p className="max-w-36 text-xs text-muted-foreground">{settingsMessage}</p> : null}
        </div>
      </div>
    </div>
  )
}
