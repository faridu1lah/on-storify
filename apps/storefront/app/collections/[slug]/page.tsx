import { cache } from "react"
import { notFound } from "next/navigation"
import type { Metadata } from "next"
import Image from "next/image"
import { ShopPageClient } from "@/components/shop-page-client"
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav"
import { siteOrigin } from "@/lib/public-url"
import { createSeo, serializeJsonLd } from "@/lib/seo"
import { getCompanySettings } from "@/lib/services/company.service"
import { getCollectionBySlug } from "@/lib/services/collections.service"
import { getProductsByCollection } from "@/lib/services/products.service"
import { getTranslations } from "next-intl/server"

const loadPageData = cache(getCollectionBySlug)

export const revalidate = 1800

interface CollectionPageProps {
  params: Promise<{ slug: string }>
}

export async function generateMetadata({ params }: CollectionPageProps): Promise<Metadata> {
  const { slug } = await params
  const collection = await loadPageData(slug)
  if (!collection) return { title: (await getTranslations("metadata"))("collectionNotFound") }
  const settings = await getCompanySettings()
  const { buildMetadata } = createSeo(siteOrigin(settings))

  return buildMetadata({
    title: collection.title,
    description: collection.description,
    path: `/collections/${collection.slug}`,
    image: collection.image,
    keywords: [collection.title, collection.subtitle, `${collection.title} products`],
    siteName: settings.name,
    language: settings.defaultLanguage,
  })
}

export default async function CollectionPage({ params }: CollectionPageProps) {
  const { slug } = await params
  const collection = await loadPageData(slug)

  if (!collection) notFound()

  const collectionProducts = await getProductsByCollection(slug)
  const settings = await getCompanySettings()
  const { absoluteUrl, absoluteImageUrl, buildBreadcrumbJsonLd } = createSeo(siteOrigin(settings))
  const collectionJsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: collection.title,
    description: collection.description,
    url: absoluteUrl(`/collections/${collection.slug}`),
    image: absoluteImageUrl(collection.image),
    isPartOf: {
      "@type": "WebSite",
      name: settings.name,
      url: absoluteUrl("/"),
    },
    about: {
      "@type": "Brand",
      name: settings.name,
    },
    mainEntity: {
      "@type": "ItemList",
      itemListElement: collectionProducts.map((product, index) => ({
        "@type": "ListItem",
        position: index + 1,
        url: absoluteUrl(`/shop/${product.slug}`),
        name: product.name,
      })),
    },
  }
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Shop", path: "/shop" },
    { name: collection.title, path: `/collections/${collection.slug}` },
  ])

  return (
    <>
      <main className="pt-17">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(collectionJsonLd) }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbJsonLd) }} />
        <div className="relative h-[50vh] min-h-[400px] overflow-hidden">
          <Image src={collection.image} alt={collection.title} fill className="object-cover" sizes="100vw" preload />
          <div className="absolute inset-0 bg-foreground/40" />
          <div className="absolute inset-0 flex flex-col justify-end">
            <div className="mx-auto max-w-7xl w-full px-6 pb-12 lg:px-8 lg:pb-16">
              <BreadcrumbNav
                tone="inverse"
                items={[
                  { label: "Home", href: "/" },
                  { label: "Collections", href: "/shop" },
                  { label: collection.title },
                ]}
              />
              <p className="mt-4 text-xs font-medium uppercase tracking-[0.3em] text-[#c9a96e]">{collection.subtitle}</p>
              <h1 className="mt-2 font-serif text-4xl font-bold text-[#faf8f5] md:text-5xl lg:text-6xl text-balance">{collection.title}</h1>
              <p className="mt-3 text-base text-[#faf8f5]/80 max-w-xl leading-relaxed">{collection.description}</p>
            </div>
          </div>
        </div>

        <ShopPageClient products={collectionProducts} showCollectionFilter={false} productsPerRow={settings.productsPerRow} />
      </main>
    </>
  )
}
