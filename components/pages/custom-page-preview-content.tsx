"use client"

import { type ReactNode, useEffect, useMemo, useState } from "react"
import { AboutSection } from "@/components/sections/about-section"
import { CollectionsShowcaseSection } from "@/components/sections/collections-showcase-section"
import { ContactSection } from "@/components/sections/contact-section"
import { EditorialHeroSection } from "@/components/sections/editorial-hero-section"
import { PageBlockBackground, PageGoogleMapComponent, PageGridSection, PageImageComponent, PageTextComponent, PageTextSection } from "@/components/pages/page-builder-blocks"
import { FeaturedProductsSection } from "@/components/sections/featured-products-section"
import { HeroSection } from "@/components/sections/hero-section"
import { MarqueeBanner } from "@/components/sections/marquee-banner"
import { NewsletterSection } from "@/components/sections/newsletter-section"
import { TestimonialsSection } from "@/components/sections/testimonials-section"
import { WeddingCta } from "@/components/sections/wedding-cta"
import { ShopPageClient } from "@/components/shop-page-client"
import {
  buildPageBuilderItemsFromContent,
  GRID_SECTION_BLOCK_ID,
  normalizeGridChildren,
  type PageBuilderBlockItem,
  type PageBuilderItem,
} from "@/lib/page-builder-definitions"
import { sanitizeHtml } from "@/lib/sanitize-html"
import type { Collection, Product } from "@/lib/types"
import { selectAndOrderBySlugs } from "@/lib/collection-order"
import { filterFeaturedGridProducts } from "@/lib/featured-product-filter"

type CustomPagePreviewContentProps = {
  content: string
}

export function CustomPagePreviewContent({ content }: CustomPagePreviewContentProps) {
  const [products, setProducts] = useState<Product[]>([])
  const [collections, setCollections] = useState<Collection[]>([])
  const [productsPerRow, setProductsPerRow] = useState<3 | 4 | 5>(3)

  useEffect(() => {
    void (async () => {
      const [productsResponse, collectionsResponse, companyResponse] = await Promise.all([
        fetch("/api/products", { cache: "no-store" }).catch(() => null),
        fetch("/api/admin/collections", { cache: "no-store" }).catch(() => null),
        fetch("/api/company", { cache: "no-store" }).catch(() => null),
      ])

      if (productsResponse?.ok) {
        const data = (await productsResponse.json().catch(() => null)) as { products?: Product[] } | null
        setProducts(Array.isArray(data?.products) ? data.products : [])
      }

      if (collectionsResponse?.ok) {
        const data = (await collectionsResponse.json().catch(() => null)) as { collections?: Collection[] } | null
        setCollections(Array.isArray(data?.collections) ? data.collections : [])
      }

      if (companyResponse?.ok) {
        const data = (await companyResponse.json().catch(() => null)) as { settings?: { productsPerRow?: 3 | 4 | 5 } } | null
        setProductsPerRow(data?.settings?.productsPerRow || 3)
      }
    })()
  }, [])

  const items = useMemo(() => buildPageBuilderItemsFromContent(content), [content])

  function renderPreviewItems(entries: PageBuilderItem[]): ReactNode {
    return entries.map((item, index) => {
      if (item.kind === "legacy-html") {
        if (!item.html.trim()) return null
        return <div key={`html-${item.instanceId}-${index}`} className="page-richtext" dangerouslySetInnerHTML={{ __html: sanitizeHtml(item.html) }} />
      }

      return (
        <PageBlockBackground key={`background-${item.instanceId}-${index}`} color={item.values.backgroundColor}>
          {renderPreviewBlock(item, index)}
        </PageBlockBackground>
      )
    })
  }

  function renderPreviewBlock(item: PageBuilderBlockItem, index: number): ReactNode {
    if (item.blockId === GRID_SECTION_BLOCK_ID) {
      const children = normalizeGridChildren(item.children, Number.parseInt(item.values.areaCount || "2", 10) || 2)
      return (
        <PageGridSection key={`block-${item.instanceId}-${index}`} values={item.values}>
          {Object.entries(children).map(([slotKey, slotItems]) => (
            <div key={slotKey} className="min-w-0">
              {renderPreviewItems(slotItems)}
            </div>
          ))}
        </PageGridSection>
      )
    }

    if (item.blockId === "text-section") {
      return <PageTextSection key={`block-${index}`} values={item.values} />
    }

    if (item.blockId === "text-component") {
      return <PageTextComponent key={`block-${index}`} values={item.values} />
    }

    if (item.blockId === "image-component") {
      return <PageImageComponent key={`block-${index}`} values={item.values} />
    }

    if (item.blockId === "google-map-component") {
      return <PageGoogleMapComponent key={`block-${index}`} values={item.values} />
    }

    if (item.blockId === "shop-with-filters") {
      return <ShopPageClient key={`block-${index}`} products={products} productsPerRow={productsPerRow} />
    }

    if (item.blockId === "home-hero") {
      return (
        <HeroSection
          key={`block-${index}`}
          backgroundImage={item.values.backgroundImage || undefined}
          backgroundAlt={item.values.backgroundAlt || undefined}
          eyebrow={item.values.eyebrow || undefined}
          title={item.values.title || undefined}
          description={item.values.description || undefined}
          primaryButtonLabel={item.values.primaryButtonLabel || undefined}
          primaryButtonUrl={item.values.primaryButtonUrl || undefined}
          secondaryButtonLabel={item.values.secondaryButtonLabel || undefined}
          secondaryButtonUrl={item.values.secondaryButtonUrl || undefined}
          showScrollIndicator={item.values.showScrollIndicator !== "false"}
        />
      )
    }

    if (item.blockId === "editorial-hero") {
      return (
        <EditorialHeroSection
          key={`block-${index}`}
          image={item.values.image || undefined}
          imageAlt={item.values.imageAlt || undefined}
          imagePosition={item.values.imagePosition === "left" ? "left" : "right"}
          imageBadgeText={item.values.imageBadgeText ?? "Modern Hero"}
          eyebrow={item.values.eyebrow || undefined}
          title={item.values.title || undefined}
          description={item.values.description || undefined}
          detailTitle={item.values.detailTitle || undefined}
          detailText={item.values.detailText || undefined}
          primaryButtonLabel={item.values.primaryButtonLabel || undefined}
          primaryButtonUrl={item.values.primaryButtonUrl || undefined}
          secondaryButtonLabel={item.values.secondaryButtonLabel || undefined}
          secondaryButtonUrl={item.values.secondaryButtonUrl || undefined}
        />
      )
    }

    if (item.blockId === "home-marquee-banner") {
      return <MarqueeBanner key={`block-${index}`} items={(item.values.items || "").split("\n").map((entry) => entry.trim()).filter(Boolean)} />
    }

    if (item.blockId === "home-collections") {
      return (
        <CollectionsShowcaseSection
          key={`block-${index}`}
          collections={selectAndOrderBySlugs(collections, item.values.collectionOrder)}
          eyebrow={item.values.eyebrow || undefined}
          title={item.values.title || undefined}
          description={item.values.description || undefined}
        />
      )
    }

    if (item.blockId === "home-featured-products") {
      return <FeaturedProductsSection key={`block-${index}`} products={products.filter((product) => product.isFeatured)} eyebrow={item.values.eyebrow || undefined} title={item.values.title || undefined} buttonLabel={item.values.buttonLabel || undefined} buttonUrl={item.values.buttonUrl || undefined} />
    }

    if (item.blockId === "home-about") {
      return (
        <AboutSection
          key={`block-${index}`}
          imageSrc={item.values.imageSrc || undefined}
          imageAlt={item.values.imageAlt || undefined}
          imagePosition={item.values.imagePosition === "right" ? "right" : "left"}
          eyebrow={item.values.eyebrow || undefined}
          title={item.values.title || undefined}
          bodyOne={item.values.bodyOne || undefined}
          bodyTwo={item.values.bodyTwo || undefined}
          valueOneTitle={item.values.valueOneTitle || undefined}
          valueOneDescription={item.values.valueOneDescription || undefined}
          valueTwoTitle={item.values.valueTwoTitle || undefined}
          valueTwoDescription={item.values.valueTwoDescription || undefined}
          valueThreeTitle={item.values.valueThreeTitle || undefined}
          valueThreeDescription={item.values.valueThreeDescription || undefined}
          buttonLabel={item.values.buttonLabel || undefined}
          buttonUrl={item.values.buttonUrl || undefined}
        />
      )
    }

    if (item.blockId === "home-wedding-cta") {
      return (
        <WeddingCta
          key={`block-${index}`}
          eyebrow={item.values.eyebrow || undefined}
          title={item.values.title || undefined}
          description={item.values.description || undefined}
          primaryButtonLabel={item.values.primaryButtonLabel || undefined}
          primaryButtonUrl={item.values.primaryButtonUrl || undefined}
          secondaryButtonLabel={item.values.secondaryButtonLabel || undefined}
          secondaryButtonUrl={item.values.secondaryButtonUrl || undefined}
          imageSrc={item.values.imageSrc || undefined}
          imageAlt={item.values.imageAlt || undefined}
          imagePosition={item.values.imagePosition === "left" ? "left" : "right"}
        />
      )
    }

    if (item.blockId === "home-testimonials") {
      return (
        <TestimonialsSection
          key={`block-${index}`}
          eyebrow={item.values.eyebrow || undefined}
          title={item.values.title || undefined}
          showGoogleBadge={item.values.showGoogleBadge === "true"}
          googleRating={item.values.googleRating || undefined}
          googleReviewCount={item.values.googleReviewCount || undefined}
          googleBusinessUrl={item.values.googleBusinessUrl || undefined}
          testimonialOneName={item.values.testimonialOneName || undefined}
          testimonialOneLocation={item.values.testimonialOneLocation || undefined}
          testimonialOneText={item.values.testimonialOneText || undefined}
          testimonialTwoName={item.values.testimonialTwoName || undefined}
          testimonialTwoLocation={item.values.testimonialTwoLocation || undefined}
          testimonialTwoText={item.values.testimonialTwoText || undefined}
          testimonialThreeName={item.values.testimonialThreeName || undefined}
          testimonialThreeLocation={item.values.testimonialThreeLocation || undefined}
          testimonialThreeText={item.values.testimonialThreeText || undefined}
        />
      )
    }

    if (item.blockId === "home-newsletter") {
      return (
        <NewsletterSection
          key={`block-${index}`}
          shopName="Your Store"
          eyebrow={item.values.eyebrow || undefined}
          title={item.values.title || undefined}
          description={item.values.description || undefined}
          buttonLabel={item.values.buttonLabel || undefined}
          disclaimer={item.values.disclaimer || undefined}
        />
      )
    }

    if (item.blockId === "contact-section") {
      return (
        <ContactSection
          key={`block-${index}`}
          eyebrow={item.values.eyebrow || undefined}
          title={item.values.title || undefined}
          description={item.values.description || undefined}
          detailsEyebrow={item.values.detailsEyebrow || undefined}
          detailsTitle={item.values.detailsTitle || undefined}
          detailsDescription={item.values.detailsDescription || undefined}
          contactEmail={item.values.contactEmail || undefined}
          contactPhone={item.values.contactPhone || undefined}
          contactAddress={item.values.contactAddress || undefined}
          contactHours={item.values.contactHours || undefined}
          formEyebrow={item.values.formEyebrow || undefined}
          formTitle={item.values.formTitle || undefined}
          submitLabel={item.values.submitLabel || undefined}

        />
      )
    }

    if (item.blockId === "featured-showcase-grid") {
      const count = Math.max(2, Math.min(4, Number.parseInt(item.values.productCount || "4", 10) || 4))
      const filtered = filterFeaturedGridProducts(products, item.values)

      return (
        <FeaturedProductsSection
          key={`block-${index}`}
          products={filtered.slice(0, count)}
          eyebrow={item.values.eyebrow || "Featured"}
          title={item.values.title || "New Arrivals"}
          buttonLabel={item.values.buttonLabel || "View All Products"}
          buttonUrl={item.values.buttonUrl || "/shop"}
        />
      )
    }

    return null
  }

  return <>{renderPreviewItems(items)}</>
}
