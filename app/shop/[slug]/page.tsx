import { cache } from "react"
import { notFound } from "next/navigation"
import type { Metadata } from "next"
import { ProductDetailClient } from "@/components/product-detail-client"
import { siteOrigin } from "@/lib/public-url"
import { createSeo, stripHtml, truncate, serializeJsonLd } from "@/lib/seo"
import { getCompanySettings } from "@/lib/services/company.service"
import { getProductBySlug, getRelatedProducts } from "@/lib/services/products.service"
import { evaluateShippingCost } from "@/lib/services/shipping-rules.service"
import { getProductReviews } from "@/lib/services/reviews.service"
import { getTranslations } from "next-intl/server"

const loadPageData = cache(getProductBySlug)

export const revalidate = 1800

interface ProductPageProps {
  params: Promise<{ slug: string }>
}

export async function generateMetadata({ params }: ProductPageProps): Promise<Metadata> {
  const { slug } = await params
  const product = await loadPageData(slug)
  if (!product) return { title: (await getTranslations("metadata"))("productNotFound") }
  const settings = await getCompanySettings()
  const { buildMetadata } = createSeo(siteOrigin(settings))
  const description = product.seoDescription?.trim() || truncate(stripHtml(product.description), 160)
  const seoTitle = product.seoTitle?.trim()

  const metadata = buildMetadata({
    title: seoTitle || product.name,
    description,
    path: `/shop/${product.slug}`,
    image: product.images[0],
    keywords: product.tags.length ? product.tags : [product.name],
    siteName: settings.name,
    language: settings.defaultLanguage,
  })

  return seoTitle ? { ...metadata, title: { absolute: seoTitle } } : metadata
}

export default async function ProductPage({ params }: ProductPageProps) {
  const { slug } = await params
  const product = await loadPageData(slug)

  if (!product) {
    notFound()
  }

  const [related, settings, reviewData] = await Promise.all([
    getRelatedProducts(product),
    getCompanySettings(),
    getProductReviews(product.id),
  ])
  const { absoluteUrl, absoluteImageUrl, buildBreadcrumbJsonLd } = createSeo(siteOrigin(settings))
  const shippingDetails = (await Promise.all(
    settings.deliveryCountries.map(async (country) => {
      const shipping = await evaluateShippingCost(country, "", product.price).catch(() => null)
      if (!shipping) return null
      return {
        "@type": "OfferShippingDetails",
        shippingRate: {
          "@type": "MonetaryAmount",
          value: shipping.cost,
          currency: settings.currency,
        },
        shippingDestination: {
          "@type": "DefinedRegion",
          addressCountry: country,
        },
      }
    })
  )).filter(detail => detail !== null)
  const productJsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: stripHtml(product.description),
    image: product.images.map((image) => absoluteImageUrl(image)),
    sku: product.sku || product.id,
    brand: {
      "@type": "Brand",
      name: settings.name,
    },
    url: absoluteUrl(`/shop/${product.slug}`),
    keywords: product.tags.join(", "),
    additionalProperty: product.details.map((detail) => ({
      "@type": "PropertyValue",
      name: detail.label,
      value: detail.content,
    })),
    ...(reviewData.summary.count > 0 ? {
      aggregateRating: {
        "@type": "AggregateRating",
        ratingValue: reviewData.summary.average,
        reviewCount: reviewData.summary.count,
        bestRating: 5,
        worstRating: 1,
      },
      review: reviewData.reviews.slice(0, 20).map((review) => ({
        "@type": "Review",
        name: review.title || `Review of ${product.name}`,
        reviewBody: review.content,
        datePublished: review.createdAt.slice(0, 10),
        author: { "@type": "Person", name: review.userName },
        reviewRating: {
          "@type": "Rating",
          ratingValue: review.rating,
          bestRating: 5,
          worstRating: 1,
        },
      })),
    } : {}),
    offers: {
      "@type": "Offer",
      url: absoluteUrl(`/shop/${product.slug}`),
      priceCurrency: settings.currency,
      price: product.price,
      validFrom: product.updatedAt
        ? new Date(product.updatedAt).toISOString()
        : undefined,
      priceValidUntil: new Date(new Date().setFullYear(new Date().getFullYear() + 1)).toISOString().slice(0, 10),
      availability: product.stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      itemCondition: "https://schema.org/NewCondition",
      ...(shippingDetails.length ? { shippingDetails } : {}),
      hasMerchantReturnPolicy: {
        "@type": "MerchantReturnPolicy",
        applicableCountry: settings.deliveryCountries,
        returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow",
        merchantReturnDays: 14,
        returnMethod: "https://schema.org/ReturnByMail",
        returnFees: "https://schema.org/ReturnFeesCustomerResponsibility",
        merchantReturnLink: absoluteUrl("/returns-exchanges"),
      },
      seller: {
        "@type": "Organization",
        name: settings.name,
        url: absoluteUrl("/"),
      },
    },
  }
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Shop", path: "/shop" },
    { name: product.name, path: `/shop/${product.slug}` },
  ])

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(productJsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbJsonLd) }} />
      <ProductDetailClient product={product} related={related} />
    </>
  )
}
