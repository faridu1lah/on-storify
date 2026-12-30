"use client"

import ShopImage from "next/image"
import { useEffect, useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { MollieMethodBadges } from "@/components/mollie-method-badges"
import { useFormatter, useNow, useTranslations } from "next-intl"
import type { SiteLanguage } from "@/i18n/config"
import { getPublicCompanySettings, invalidatePublicCompanySettingsCache } from "@/lib/public-company-client"
import { useSession } from "@/lib/session-context"

type FooterMenuLink = {
  id: string
  label: string
  href: string
}

type FooterMenuSection = {
  id: string
  label: string
  href: string | null
  children: FooterMenuLink[]
}

function getDesktopFooterGridClass(count: number) {
  if (count <= 1) return "lg:grid-cols-1"
  if (count === 2) return "lg:grid-cols-2"
  if (count === 3) return "lg:grid-cols-3"
  if (count === 4) return "lg:grid-cols-4"
  if (count === 5) return "lg:grid-cols-5"
  return "lg:grid-cols-6"
}

export function SiteFooter({
  initialFooterSections,
  initialShop,
}: {
  initialFooterSections: FooterMenuSection[]
  initialShop: {
    name: string
    description: string
    logoUrl: string | null
    socialLinks: {
      instagram: string
      facebook: string
      tiktok: string
      pinterest: string
    }
    defaultLanguage: SiteLanguage
  }
}) {
  const pathname = usePathname()
  const { user } = useSession()
  const [shop, setShop] = useState(initialShop)
  const [footerSections, setFooterSections] = useState<FooterMenuSection[]>(initialFooterSections)
  const t = useTranslations()
  const format = useFormatter()
  const now = useNow()

  async function loadShopSettings() {
    const settings = await getPublicCompanySettings()
    if (settings) {
      setShop({
        name: settings.name,
        description: settings.description,
        logoUrl: settings.logoUrl ?? null,
        socialLinks: {
          instagram: settings.socialLinks?.instagram ?? "",
          facebook: settings.socialLinks?.facebook ?? "",
          tiktok: settings.socialLinks?.tiktok ?? "",
          pinterest: settings.socialLinks?.pinterest ?? "",
        },
        defaultLanguage: settings.defaultLanguage === "nl" ? "nl" : "en",
      })
    }
  }

  useEffect(() => {
    function handleCompanySettingsChanged() {
      invalidatePublicCompanySettingsCache()
      void loadShopSettings()
    }

    window.addEventListener("company-settings-changed", handleCompanySettingsChanged)
    return () => window.removeEventListener("company-settings-changed", handleCompanySettingsChanged)
  }, [])

  const renderedSections = footerSections

  const hideFooter =
    pathname === "/admin/pages/new" ||
    /^\/admin\/pages\/[^/]+\/edit$/.test(pathname) ||
    pathname === "/admin/products/new" ||
    /^\/admin\/products\/[^/]+\/edit$/.test(pathname)

  return (
    <footer className={`bg-background border-t border-border ${hideFooter ? "hidden" : ""}`}>
      <div className="mx-auto max-w-7xl px-6 py-16 lg:px-8 lg:py-20">
        <div className="grid gap-12 lg:grid-cols-[280px_minmax(0,1fr)] lg:gap-16">
          {/* Brand column */}
          <div>
            <Link href="/" className="font-serif text-xl font-bold text-foreground">
              {shop.logoUrl ? (
                <ShopImage unoptimized={!shop.logoUrl.startsWith("/api/uploads/") && !shop.logoUrl.startsWith("/images/")} width={180} height={60} src={shop.logoUrl} alt={`${shop.name} logo`} className="h-12 w-auto object-contain" />
              ) : (
                shop.name
              )}
            </Link>
            <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
              {shop.description}
            </p>
          </div>

          {/* Link columns */}
          <div
            className={`grid grid-cols-2 gap-x-8 gap-y-10 sm:gap-x-10 sm:gap-y-12 ${getDesktopFooterGridClass(renderedSections.length)} lg:gap-10`}
          >
            {renderedSections.map((section) => (
              <div key={section.id} className="min-w-0">
                {section.href ? (
                  <h2 className="text-xs font-semibold uppercase tracking-widest text-foreground">
                    <Link href={section.href} className="transition-colors hover:text-primary">
                      {section.label}
                    </Link>
                  </h2>
                ) : (
                  <h2 className="text-xs font-semibold uppercase tracking-widest text-foreground">
                    {section.label}
                  </h2>
                )}
                <ul className="mt-4 flex flex-col gap-3">
                  {section.children.map((link) => (
                    <li key={link.id}>
                      <Link
                        href={link.href}
                        className="break-words text-sm leading-6 text-muted-foreground transition-colors hover:text-primary"
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            {renderedSections.length === 0 && user?.role === "admin" ? (
              <div>
                <h2 className="text-xs font-semibold uppercase tracking-widest text-foreground">{t("footer.footerMenu")}</h2>
                <div className="mt-4">
                  <Link href="/admin/menus" className="text-sm text-primary transition-colors hover:text-primary/80">
                    {t("footer.noFooterMenuYet")}
                  </Link>
                </div>
              </div>
            ) : null}
          </div>
        </div>

        <MollieMethodBadges/>

        {/* Bottom bar */}
        <div className="mt-4 flex flex-col items-center justify-between gap-4 border-t border-border pt-8 sm:flex-row">
          <p className="text-xs text-muted-foreground">
            &copy; {format.dateTime(now, { year: "numeric" })} {shop.logoUrl || !shop.name ? t("footer.allRightsReserved") : `${shop.name}. ${t("footer.allRightsReserved")}`} Powered by <a className="text-primary" href="https://quixor.nl">Quixor</a>
          </p>
          <div className="flex gap-6">
            <Link href="/privacy-policy" className="text-xs text-muted-foreground transition-colors hover:text-primary">
              {t("footer.privacyPolicy")}
            </Link>
            <Link href="/terms-of-service" className="text-xs text-muted-foreground transition-colors hover:text-primary">
              {t("footer.termsOfService")}
            </Link>
          </div>
        </div>
      </div>
    </footer>
  )
}
