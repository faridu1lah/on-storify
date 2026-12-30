import { cache } from "react"
import { notFound } from "next/navigation"
import type { Metadata } from "next"
import { CustomPageView } from "@/components/pages/custom-page-view"
import { siteOrigin } from "@/lib/public-url"
import { createSeo, stripHtml, truncate, serializeJsonLd } from "@/lib/seo"
import { getCompanySettings } from "@/lib/services/company.service"
import { getPublishedPageBySlug } from "@/lib/services/pages.service"
import { getTranslations } from "next-intl/server"

const loadPageData = cache(getPublishedPageBySlug)

export const revalidate = 300

interface PageProps {
  params: Promise<{ slug: string }>
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params
  const page = await loadPageData(slug)
  if (!page) return { title: (await getTranslations("metadata"))("pageNotFound") }
  const settings = await getCompanySettings()
  const { buildMetadata } = createSeo(siteOrigin(settings))

  return buildMetadata({
    title: page.title,
    description: truncate(page.heroDescription || stripHtml(page.content), 160),
    path: `/${page.slug}`,
    canonicalPath: page.isHomePage ? "/" : `/${page.slug}`,
    image: page.heroImage || null,
    keywords: [page.title, "custom page"],
    noIndex: page.isHomePage,
    siteName: settings.name,
    language: settings.defaultLanguage,
  })
}

export default async function CustomPageRoot({ params }: PageProps) {
  const { slug } = await params
  const page = await loadPageData(slug)
  if (!page) notFound()
  const settings = await getCompanySettings()
  const { absoluteUrl, absoluteImageUrl, buildBreadcrumbJsonLd } = createSeo(siteOrigin(settings))
  const canonicalUrl = absoluteUrl(page.isHomePage ? "/" : `/${page.slug}`)
  const siteUrl = absoluteUrl("/")
  const organizationId = `${siteUrl}#organization`
  const websiteId = `${siteUrl}#website`
  const webpageId = `${canonicalUrl}#webpage`
  const breadcrumbId = `${canonicalUrl}#breadcrumb`
  const description = truncate(page.heroDescription || stripHtml(page.content) || settings.description, 500)
  const pageType = page.slug === "shop" ? "CollectionPage" : page.slug === "about" ? "AboutPage" : page.slug === "contact" ? "ContactPage" : "WebPage"
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: page.title, path: page.isHomePage ? "/" : `/${page.slug}` },
  ])
  const { "@context": _breadcrumbContext, ...breadcrumbNode } = breadcrumbJsonLd
  const pageJsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "OnlineStore",
        "@id": organizationId,
        name: settings.name,
        url: siteUrl,
        description: settings.description,
        logo: settings.logoUrl
          ? { "@type": "ImageObject", url: absoluteImageUrl(settings.logoUrl) }
          : undefined,
        image: settings.logoUrl ? absoluteImageUrl(settings.logoUrl) : page.heroImage ? absoluteImageUrl(page.heroImage) : undefined,
        email: settings.contactEmail || undefined,
        telephone: settings.contactPhone || undefined,
        address: settings.contactAddress
          ? { "@type": "PostalAddress", streetAddress: settings.contactAddress }
          : undefined,
        sameAs: Object.values(settings.socialLinks).filter(Boolean),
        contactPoint: settings.contactEmail || settings.contactPhone
          ? {
              "@type": "ContactPoint",
              contactType: "customer support",
              email: settings.contactEmail || undefined,
              telephone: settings.contactPhone || undefined,
              areaServed: settings.deliveryCountries,
              availableLanguage: settings.defaultLanguage,
            }
          : undefined,
        currenciesAccepted: settings.currency,
        paymentAccepted: settings.paymentMethods.map((method) => method === "cod" ? "Cash on Delivery" : "Mollie"),
        areaServed: settings.deliveryCountries,
      },
      {
        "@type": "WebSite",
        "@id": websiteId,
        url: siteUrl,
        name: settings.name,
        description: settings.description,
        inLanguage: settings.defaultLanguage,
        publisher: { "@id": organizationId },
      },
      {
        "@type": pageType,
        "@id": webpageId,
        url: canonicalUrl,
        name: page.title,
        headline: page.title,
        description,
        inLanguage: settings.defaultLanguage,
        isPartOf: { "@id": websiteId },
        publisher: { "@id": organizationId },
        breadcrumb: { "@id": breadcrumbId },
        primaryImageOfPage: page.heroImage
          ? { "@type": "ImageObject", url: absoluteImageUrl(page.heroImage), caption: page.title }
          : undefined,
        image: page.heroImage ? absoluteImageUrl(page.heroImage) : undefined,
        datePublished: page.createdAt || undefined,
        dateModified: page.updatedAt,
        potentialAction: { "@type": "ReadAction", target: [canonicalUrl] },
      },
      {
        ...breadcrumbNode,
        "@id": breadcrumbId,
      },
    ],
  }

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(pageJsonLd) }} />
      <CustomPageView
        title={page.title}
        slug={page.slug}
        heroImage={page.heroImage}
        heroDescription={page.heroDescription}
        content={page.content}
        isFullWidth={page.isFullWidth}
        showHero={page.showHero}
      />
    </>
  )
}
