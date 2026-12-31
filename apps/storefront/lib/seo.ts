import {shopUrl} from "./shop-origin"
import type { Metadata } from "next"
import type { CompanySettings } from "@/lib/services/company.service"

const DEFAULT_IMAGE = "/placeholder.png"

type BuildMetadataInput = {
  title?: string
  description?: string
  path?: string
  canonicalPath?: string
  image?: string | null
  keywords?: string[]
  noIndex?: boolean
  type?: "website" | "article"
  siteName?: string
  language?: string
}

function getOpenGraphLocale(language?: string) {
  return language === "nl" ? "nl_NL" : "en_US"
}

export function serializeJsonLd(value: object) {
  return JSON.stringify(value).replace(/</g, "\\u003c")
}

export function stripHtml(value: string) {
  return value.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim()
}

export function truncate(value: string, maxLength: number) {
  if (value.length <= maxLength) return value
  return `${value.slice(0, Math.max(0, maxLength - 1)).trimEnd()}…`
}

export function createSeo(siteUrl: string) {
  function absoluteUrl(path = "/") {
    if (/^https?:\/\//i.test(path)) return path
    const normalizedPath = path.startsWith("/") ? path : `/${path}`
    return shopUrl(siteUrl,normalizedPath)
  }

  function absoluteImageUrl(image?: string | null) {
    if (!image) return absoluteUrl(DEFAULT_IMAGE)
    if (/^https?:\/\//i.test(image)) return image
    return absoluteUrl(image)
  }

  function buildOrganizationJsonLd(settings: CompanySettings) {
    const contactPoints = [
      settings.contactEmail || settings.contactPhone
        ? {
            "@type": "ContactPoint",
            email: settings.contactEmail || undefined,
            telephone: settings.contactPhone || undefined,
            contactType: "customer support",
            areaServed: settings.deliveryCountries,
            availableLanguage: [settings.defaultLanguage],
          }
        : null,
    ].filter(Boolean)

    return {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: settings.name,
      description: settings.description,
      url: absoluteUrl("/"),
      logo: settings.logoUrl ? absoluteUrl(settings.logoUrl) : undefined,
      image: settings.logoUrl ? absoluteUrl(settings.logoUrl) : absoluteImageUrl(),
      email: settings.contactEmail || undefined,
      telephone: settings.contactPhone || undefined,
      address: settings.contactAddress
        ? {
            "@type": "PostalAddress",
            streetAddress: settings.contactAddress,
          }
        : undefined,
      sameAs: Object.values(settings.socialLinks).filter(Boolean),
      contactPoint: contactPoints.length > 0 ? contactPoints : undefined,
    }
  }

  function buildWebsiteJsonLd(settings: CompanySettings) {
    return {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: settings.name,
      url: absoluteUrl("/"),
      description: settings.description,
      publisher: {
        "@type": "Organization",
        name: settings.name,
        url: absoluteUrl("/"),
      },
    }
  }

  function buildStoreJsonLd(settings: CompanySettings) {
    return {
      "@context": "https://schema.org",
      "@type": "Store",
      name: settings.name,
      description: settings.description,
      url: absoluteUrl("/"),
      image: settings.logoUrl ? absoluteUrl(settings.logoUrl) : absoluteImageUrl(),
      logo: settings.logoUrl ? absoluteUrl(settings.logoUrl) : undefined,
      email: settings.contactEmail || undefined,
      telephone: settings.contactPhone || undefined,
      address: settings.contactAddress
        ? {
            "@type": "PostalAddress",
            streetAddress: settings.contactAddress,
          }
        : undefined,
      openingHours: settings.contactHours || undefined,
      paymentAccepted: settings.paymentMethods.map((method) => (method === "cod" ? "Cash on Delivery" : "Mollie")),
      currenciesAccepted: settings.currency,
      areaServed: settings.deliveryCountries,
    }
  }

  function buildBreadcrumbJsonLd(items: Array<{ name: string; path: string }>) {
    return {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: items.map((item, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: item.name,
        item: absoluteUrl(item.path),
      })),
    }
  }

  function buildMetadata({
    title,
    description,
    path = "/",
    canonicalPath,
    image,
    keywords = [],
    noIndex = false,
    type = "website",
    siteName,
    language,
  }: BuildMetadataInput): Metadata {
    const trimmedDescription = description?.trim()
    const resolvedDescription = trimmedDescription ? truncate(trimmedDescription, 160) : undefined
    const resolvedImage = absoluteImageUrl(image)
    const resolvedTitle = title || undefined
    const trimmedTitle = title?.trim()
    const titleAlreadyIncludesSiteName = Boolean(siteName) && (trimmedTitle === siteName || trimmedTitle?.endsWith(` | ${siteName}`))
    const resolvedSocialTitle = trimmedTitle
      ? titleAlreadyIncludesSiteName || !siteName ? trimmedTitle : `${trimmedTitle} | ${siteName}`
      : siteName
    const resolvedKeywords = Array.from(new Set(keywords.filter(Boolean)))

    return {
      title: titleAlreadyIncludesSiteName && trimmedTitle ? { absolute: trimmedTitle } : resolvedTitle,
      description: resolvedDescription,
      keywords: resolvedKeywords.length ? resolvedKeywords : undefined,
      alternates: {
        canonical: canonicalPath || path ? shopUrl(siteUrl,canonicalPath || path || "/") : undefined,
      },
      openGraph: {
        type,
        url: shopUrl(siteUrl,canonicalPath || path || "/"),
        title: resolvedSocialTitle,
        description: resolvedDescription,
        siteName,
        locale: getOpenGraphLocale(language),
        images: [
          {
            url: resolvedImage,
            alt: title || siteName || "",
          },
        ],
      },
      twitter: {
        card: "summary_large_image",
        title: resolvedSocialTitle,
        description: resolvedDescription,
        images: [resolvedImage],
      },
      robots: noIndex
        ? {
            index: false,
            follow: false,
            googleBot: {
              index: false,
              follow: false,
              noimageindex: true,
            },
          }
        : {
            index: true,
            follow: true,
            googleBot: {
              index: true,
              follow: true,
              "max-image-preview": "large",
              "max-snippet": -1,
              "max-video-preview": -1,
            },
          },
    }
  }

  return { absoluteUrl, absoluteImageUrl, buildOrganizationJsonLd, buildWebsiteJsonLd, buildStoreJsonLd, buildBreadcrumbJsonLd, buildMetadata }
}
