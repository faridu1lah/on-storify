import { tenantId } from "@/lib/db"
import { getTranslations } from "next-intl/server"
import type { Metadata, Viewport } from "next"
import { NextIntlClientProvider } from "next-intl"
import type { CSSProperties } from "react"
import { SiteFooter } from "@/components/layout/site-footer"
import { CookieNotice } from "@/components/layout/cookie-notice"
import { DiscountPopup } from "@/components/layout/discount-popup"
import { SiteSettingsLoader } from "@/components/layout/site-settings-loader"
import { GoogleAnalytics } from "@/components/layout/google-analytics"
import { CustomFooterScript } from "@/components/layout/custom-footer-script"
import { Navbar } from "@/components/layout/navbar"
import { StorefrontOnly } from "@/components/layout/route-chrome"
import { Toaster } from "@/components/ui/sonner"
import { CartProvider } from "@/lib/cart-context"
import { normalizeSiteLanguage } from "@/i18n/config"
import { siteOrigin } from "@/lib/public-url"
import { createSeo, serializeJsonLd } from "@/lib/seo"
import { getCompanySettings } from "@/lib/services/company.service"
import { getFooterScriptSettings, getGoogleAnalyticsSettings } from "@/lib/services/integrations.service"
import { getFooterMenuSections, getHeaderMenuItems, getSpotlightMenuItems } from "@/lib/services/menus.service"
import { StoreSettingsProvider } from "@/lib/store-settings-context"
import { SessionProvider } from "@/lib/session-context"
import { getSessionUser } from "@/lib/auth"
import { WishlistProvider } from "@/lib/wishlist-context"
import "./globals.css"

export const dynamic = "force-dynamic"

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getCompanySettings()
  const siteUrl = siteOrigin(settings)
  const { absoluteUrl, buildMetadata } = createSeo(siteUrl)

  return {
    ...buildMetadata({
      description: settings.description,
      image: settings.logoUrl || "/placeholder.png",
      siteName: settings.name,
      language: settings.defaultLanguage,
    }),
    title: {
      default: settings.name,
      template: `%s | ${settings.name}`,
    },
    metadataBase: new URL(siteUrl),
    icons: {
      icon: settings.faviconUrl ? absoluteUrl(settings.faviconUrl) : "/api/favicon",
      apple: settings.faviconUrl ? absoluteUrl(settings.faviconUrl) : "/api/favicon",
    },
  }
}

export async function generateViewport(): Promise<Viewport> {
  const settings = await getCompanySettings()

  return {
    themeColor: settings.primaryColor,
  }
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  const [settings, headerMenuItems, footerMenuSections, spotlightMenuItems, sessionUser, googleAnalytics, footerScript] = await Promise.all([
    getCompanySettings(),
    getHeaderMenuItems(),
    getFooterMenuSections(),
    getSpotlightMenuItems(),
    getSessionUser(),
    getGoogleAnalyticsSettings(),
    getFooterScriptSettings(),
  ])
  const { buildOrganizationJsonLd, buildWebsiteJsonLd, buildStoreJsonLd } = createSeo(siteOrigin(settings))
  const t = await getTranslations("common")
  const organizationJsonLd = buildOrganizationJsonLd(settings)
  const websiteJsonLd = buildWebsiteJsonLd(settings)
  const storeJsonLd = buildStoreJsonLd(settings)
  const themeStyle = {
    "--primary": settings.primaryColor,
    "--ring": settings.primaryColor,
    "--chart-1": settings.primaryColor,
    "--sidebar-primary": settings.primaryColor,
    "--accent": settings.accentColor,
    "--chart-2": settings.accentColor,
    "--background": settings.backgroundColor,
  } as CSSProperties

  return (
    <html data-shop={await tenantId()} lang={normalizeSiteLanguage(settings.defaultLanguage)} style={themeStyle}>
      <body className="min-h-screen font-sans antialiased">
        <GoogleAnalytics measurementId={googleAnalytics.enabled ? googleAnalytics.measurementId : null} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(organizationJsonLd) }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(websiteJsonLd) }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(storeJsonLd) }} />
        <NextIntlClientProvider>
          <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[200] focus:bg-background focus:p-3">
            {t("skipContent")}
          </a>
          <StoreSettingsProvider initialSettings={{ currency: settings.currency, language: normalizeSiteLanguage(settings.defaultLanguage) }}>
          <SessionProvider initialUser={sessionUser}>
            <CartProvider>
              <WishlistProvider>
              <div className="flex min-h-screen flex-col">
                <SiteSettingsLoader />
                <StorefrontOnly>
                  <Navbar
                    initialNavLinks={headerMenuItems}
                    initialSpotlightLinks={spotlightMenuItems}
                    initialShop={{
                      name: settings.name,
                      logoUrl: settings.logoUrl ?? null,
                      defaultLanguage: settings.defaultLanguage,
                    }}
                  />
                </StorefrontOnly>
                <div id="main-content" tabIndex={-1} className="flex-1">{children}</div>
                <StorefrontOnly>
                  <SiteFooter
                    initialFooterSections={footerMenuSections}
                    initialShop={{
                      name: settings.name,
                      description: settings.description,
                      logoUrl: settings.logoUrl ?? null,
                      socialLinks: {
                        instagram: settings.socialLinks.instagram,
                        facebook: settings.socialLinks.facebook,
                        tiktok: settings.socialLinks.tiktok,
                        pinterest: settings.socialLinks.pinterest,
                      },
                      defaultLanguage: settings.defaultLanguage,
                    }}
                  />
                  <CookieNotice />
                  <DiscountPopup />
                </StorefrontOnly>
                <Toaster position="top-center" expand toastOptions={{ duration: 2800 }} />
                <CustomFooterScript scripts={footerScript.filter((item) => item.enabled).map((item) => ({ id: item.id, code: item.script }))} />
              </div>
              </WishlistProvider>
            </CartProvider>
          </SessionProvider>
          </StoreSettingsProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  )
}
