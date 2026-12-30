import { cache } from "react"
import type { Metadata } from "next"
import { CustomPageView } from "@/components/pages/custom-page-view"
import { siteOrigin } from "@/lib/public-url"
import { createSeo, serializeJsonLd } from "@/lib/seo"
import { getCompanySettings } from "@/lib/services/company.service"
import { getActiveHomePage } from "@/lib/services/pages.service"
import { getTranslations } from "next-intl/server"

const loadPageData = cache(getActiveHomePage)

export const revalidate = 300

export async function generateMetadata(): Promise<Metadata> {
  const [settings, activeHomePage] = await Promise.all([getCompanySettings(), loadPageData()])
  const { buildMetadata } = createSeo(siteOrigin(settings))
  const title = activeHomePage ? `${activeHomePage.title.trim()} | ${settings.name}` : settings.name
  const description = activeHomePage?.heroDescription?.trim() || settings.description
  const image = activeHomePage?.heroImage || settings.logoUrl || "/placeholder.png"
  const keywords = [settings.name, activeHomePage?.title, "home"].filter((value): value is string => Boolean(value?.trim()))

  return buildMetadata({
    title,
    description,
    path: "/",
    image,
    keywords,
    siteName: settings.name,
    language: settings.defaultLanguage,
  })
}

export default async function Home() {
  const t = await getTranslations("home")
  const [settings, activeHomePage] = await Promise.all([getCompanySettings(), loadPageData()])
  const { absoluteUrl, buildBreadcrumbJsonLd } = createSeo(siteOrigin(settings))
  const homePageJsonLd = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: activeHomePage?.title || `${settings.name} Home`,
    url: absoluteUrl("/"),
    description: activeHomePage?.heroDescription || settings.description,
  }
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([{ name: "Home", path: "/" }])

  if (activeHomePage) {
    return (
      <>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(homePageJsonLd) }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbJsonLd) }} />
        <CustomPageView
          title={activeHomePage.title}
          slug={activeHomePage.slug}
          heroImage={activeHomePage.heroImage}
          heroDescription={activeHomePage.heroDescription}
          content={activeHomePage.content}
          isFullWidth={activeHomePage.isFullWidth}
          showHero={activeHomePage.showHero}
        />
      </>
    )
  }


  return (
    <main className="flex min-h-screen items-center justify-center px-6 text-center">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(homePageJsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbJsonLd) }} />
      <div>
        <h1 className="text-3xl font-semibold">{t("notFound")}</h1>
        <p className="mt-3 text-muted-foreground">{t("notFoundHelp")}</p>
      </div>
    </main>
  )
}
