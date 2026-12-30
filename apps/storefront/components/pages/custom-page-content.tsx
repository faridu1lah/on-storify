import { type ReactNode } from "react"
import { AboutSection } from "@/components/sections/about-section"
import { ContactSection } from "@/components/sections/contact-section"
import { CollectionsSection } from "@/components/sections/collections-section"
import { EditorialHeroSection } from "@/components/sections/editorial-hero-section"
import { FeaturedProductsSection } from "@/components/sections/featured-products-section"
import { HeroSection } from "@/components/sections/hero-section"
import { MarqueeBanner } from "@/components/sections/marquee-banner"
import { NewsletterSection } from "@/components/sections/newsletter-section"
import { PageBlockBackground, PageGoogleMapComponent, PageGridSection, PageImageComponent, PageTextComponent, PageTextSection } from "@/components/pages/page-builder-blocks"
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
import { getCompanySettings } from "@/lib/services/company.service"
import { getAllProducts, getFeaturedProducts, getProductsByCollection } from "@/lib/services/products.service"
import { filterFeaturedGridProducts } from "@/lib/featured-product-filter"

type CustomPageContentProps = {
  content: string
}

async function renderBlock(item: PageBuilderBlockItem, key: string): Promise<ReactNode> {
  const { blockId, values } = item

  if (blockId === GRID_SECTION_BLOCK_ID) {
    const children = normalizeGridChildren(item.children, Number.parseInt(values.areaCount || "2", 10) || 2)
    const slotNodes = await Promise.all(
      Object.entries(children).map(async ([slotKey, slotItems]) => (
        <div key={slotKey} className="min-w-0">
          {await renderItems(slotItems)}
        </div>
      ))
    )

    return (
      <PageGridSection key={key} values={values}>
        {slotNodes}
      </PageGridSection>
    )
  }

  if (blockId === "text-section") {
    return <PageTextSection key={key} values={values} />
  }

  if (blockId === "text-component") {
    return <PageTextComponent key={key} values={values} />
  }

  if (blockId === "image-component") {
    return <PageImageComponent key={key} values={values} />
  }

  if (blockId === "google-map-component") {
    return <PageGoogleMapComponent key={key} values={values} />
  }

  if (blockId === "shop-with-filters") {
    const settings = await getCompanySettings()
    return <ShopPageClient key={key} products={await getAllProducts()} productsPerRow={settings.productsPerRow} />
  }

  if (blockId === "home-hero") {
    return (
      <HeroSection
        key={key}
        backgroundImage={values.backgroundImage || undefined}
        backgroundAlt={values.backgroundAlt || undefined}
        eyebrow={values.eyebrow || undefined}
        title={values.title || undefined}
        description={values.description || undefined}
        primaryButtonLabel={values.primaryButtonLabel || undefined}
        primaryButtonUrl={values.primaryButtonUrl || undefined}
        secondaryButtonLabel={values.secondaryButtonLabel || undefined}
        secondaryButtonUrl={values.secondaryButtonUrl || undefined}
        showScrollIndicator={values.showScrollIndicator !== "false"}
      />
    )
  }

  if (blockId === "editorial-hero") {
    return (
      <EditorialHeroSection
        key={key}
        image={values.image || undefined}
        imageAlt={values.imageAlt || undefined}
        imagePosition={values.imagePosition === "left" ? "left" : "right"}
        imageBadgeText={values.imageBadgeText ?? "Modern Hero"}
        eyebrow={values.eyebrow || undefined}
        title={values.title || undefined}
        description={values.description || undefined}
        detailTitle={values.detailTitle || undefined}
        detailText={values.detailText || undefined}
        primaryButtonLabel={values.primaryButtonLabel || undefined}
        primaryButtonUrl={values.primaryButtonUrl || undefined}
        secondaryButtonLabel={values.secondaryButtonLabel || undefined}
        secondaryButtonUrl={values.secondaryButtonUrl || undefined}
      />
    )
  }

  if (blockId === "home-marquee-banner") {
    return (
      <MarqueeBanner
        key={key}
        items={(values.items || "").split("\n").map((item) => item.trim()).filter(Boolean)}
      />
    )
  }

  if (blockId === "home-collections") {
    return (
      <CollectionsSection
        key={key}
        order={values.collectionOrder}
        eyebrow={values.eyebrow || undefined}
        title={values.title || undefined}
        description={values.description || undefined}
      />
    )
  }

  if (blockId === "home-featured-products") {
    return <FeaturedProductsSection key={key} products={await getFeaturedProducts()} eyebrow={values.eyebrow || undefined} title={values.title || undefined} buttonLabel={values.buttonLabel || undefined} buttonUrl={values.buttonUrl || undefined} />
  }

  if (blockId === "home-about") {
    return (
      <AboutSection
        key={key}
        imageSrc={values.imageSrc || undefined}
        imageAlt={values.imageAlt || undefined}
        imagePosition={values.imagePosition === "right" ? "right" : "left"}
        eyebrow={values.eyebrow || undefined}
        title={values.title || undefined}
        bodyOne={values.bodyOne || undefined}
        bodyTwo={values.bodyTwo || undefined}
        valueOneTitle={values.valueOneTitle || undefined}
        valueOneDescription={values.valueOneDescription || undefined}
        valueTwoTitle={values.valueTwoTitle || undefined}
        valueTwoDescription={values.valueTwoDescription || undefined}
        valueThreeTitle={values.valueThreeTitle || undefined}
        valueThreeDescription={values.valueThreeDescription || undefined}
        buttonLabel={values.buttonLabel || undefined}
        buttonUrl={values.buttonUrl || undefined}
      />
    )
  }

  if (blockId === "home-wedding-cta") {
    return (
      <WeddingCta
        key={key}
        eyebrow={values.eyebrow || undefined}
        title={values.title || undefined}
        description={values.description || undefined}
        primaryButtonLabel={values.primaryButtonLabel || undefined}
        primaryButtonUrl={values.primaryButtonUrl || undefined}
        secondaryButtonLabel={values.secondaryButtonLabel || undefined}
        secondaryButtonUrl={values.secondaryButtonUrl || undefined}
        imageSrc={values.imageSrc || undefined}
        imageAlt={values.imageAlt || undefined}
        imagePosition={values.imagePosition === "left" ? "left" : "right"}
      />
    )
  }

  if (blockId === "home-testimonials") {
    return (
      <TestimonialsSection
        key={key}
        eyebrow={values.eyebrow || undefined}
        title={values.title || undefined}
        showGoogleBadge={values.showGoogleBadge === "true"}
        googleRating={values.googleRating || undefined}
        googleReviewCount={values.googleReviewCount || undefined}
        googleBusinessUrl={values.googleBusinessUrl || undefined}
        testimonialOneName={values.testimonialOneName || undefined}
        testimonialOneLocation={values.testimonialOneLocation || undefined}
        testimonialOneText={values.testimonialOneText || undefined}
        testimonialTwoName={values.testimonialTwoName || undefined}
        testimonialTwoLocation={values.testimonialTwoLocation || undefined}
        testimonialTwoText={values.testimonialTwoText || undefined}
        testimonialThreeName={values.testimonialThreeName || undefined}
        testimonialThreeLocation={values.testimonialThreeLocation || undefined}
        testimonialThreeText={values.testimonialThreeText || undefined}
      />
    )
  }

  if (blockId === "home-newsletter") {
    const settings = await getCompanySettings()
    return (
      <NewsletterSection
        key={key}
        shopName={settings.name}
        eyebrow={values.eyebrow || undefined}
        title={values.title || undefined}
        description={values.description || undefined}
        buttonLabel={values.buttonLabel || undefined}
        disclaimer={values.disclaimer || undefined}
      />
    )
  }

  if (blockId === "contact-section") {
    return (
      <ContactSection
        key={key}
        eyebrow={values.eyebrow || undefined}
        title={values.title || undefined}
        description={values.description || undefined}
        detailsEyebrow={values.detailsEyebrow || undefined}
        detailsTitle={values.detailsTitle || undefined}
        detailsDescription={values.detailsDescription || undefined}
        contactEmail={values.contactEmail || undefined}
        contactPhone={values.contactPhone || undefined}
        contactAddress={values.contactAddress || undefined}
        contactHours={values.contactHours || undefined}
        formEyebrow={values.formEyebrow || undefined}
        formTitle={values.formTitle || undefined}
        submitLabel={values.submitLabel || undefined}

      />
    )
  }

  if (blockId === "featured-showcase-grid") {
    const count = Math.max(2, Math.min(4, Number.parseInt(values.productCount || "4", 10) || 4))
    const products = filterFeaturedGridProducts(await getAllProducts(), values).slice(0, count)

    return (
      <FeaturedProductsSection
        key={key}
        products={products}
        eyebrow={values.eyebrow || "Featured"}
        title={values.title || "New Arrivals"}
        buttonLabel={values.buttonLabel || "View All Products"}
        buttonUrl={values.buttonUrl || "/shop"}
      />
    )
  }

  return null
}

async function renderItems(items: PageBuilderItem[]) {
  const nodes = await Promise.all(
    items.map(async (item, index) => {
      if (item.kind === "legacy-html") {
        if (!item.html.trim()) return null
        return <div key={`html-${item.instanceId}-${index}`} className="page-richtext" dangerouslySetInnerHTML={{ __html: sanitizeHtml(item.html) }} />
      }

      return (
        <PageBlockBackground key={`background-${item.instanceId}-${index}`} color={item.values.backgroundColor}>
          {await renderBlock(item, `block-${item.instanceId}-${index}`)}
        </PageBlockBackground>
      )
    })
  )

  return <>{nodes}</>
}

export async function CustomPageContent({ content }: CustomPageContentProps) {
  return renderItems(buildPageBuilderItemsFromContent(content))
}
