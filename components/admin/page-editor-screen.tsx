"use client"

import { useRouter } from "next/navigation"
import { type ReactNode, useEffect, useMemo, useState } from "react"
import dynamic from "next/dynamic"
import Image from "next/image"
import Link from "next/link"
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  Copy,
  ExternalLink,
  MoreVertical,
  Pencil,
  Plus,
  Save,
  Settings2,
  Trash2,
} from "lucide-react"
import { toast } from "sonner"
import { useTranslations } from "next-intl"
import { AboutSection } from "@/components/sections/about-section"
import { CollectionsShowcaseSection } from "@/components/sections/collections-showcase-section"
import { EditorialHeroSection } from "@/components/sections/editorial-hero-section"
import { FeaturedProductsSection } from "@/components/sections/featured-products-section"
import { HeroSection } from "@/components/sections/hero-section"
import { MarqueeBanner } from "@/components/sections/marquee-banner"
import { NewsletterSection } from "@/components/sections/newsletter-section"
import { ContactSection } from "@/components/sections/contact-section"
import { TestimonialsSection } from "@/components/sections/testimonials-section"
import { WeddingCta } from "@/components/sections/wedding-cta"
import { ShopPageClient } from "@/components/shop-page-client"
import { PageBlockBackground, PageGoogleMapComponent, PageGridSection, PageImageComponent, PageTextComponent, PageTextSection } from "@/components/pages/page-builder-blocks"
import { Button } from "@/components/ui/button"
import { ImagePickerDialog } from "@/components/admin/image-picker-dialog"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import {
  buildPageBuilderItemsFromContent,
  createPageBuilderItem,
  GRID_SECTION_BLOCK_ID,
  getPageBuilderDefinitions,
  normalizeGridChildren,
  serializePageBuilderItems,
  type CollectionOption,
  type MediaImageOption,
  type PageBuilderBlockItem,
  type PageBuilderDefinition,
  type PageBuilderField,
  type PageBuilderItem,
} from "@/lib/page-builder-definitions"
import { slugify } from "@/lib/utils"
import type { Collection, Product } from "@/lib/types"
import { selectAndOrderBySlugs } from "@/lib/collection-order"
import { filterFeaturedGridProducts } from "@/lib/featured-product-filter"

const TinyMCEEditor = dynamic(
  () => import("@tinymce/tinymce-react").then((mod) => mod.Editor),
  { ssr: false }
)

const pageBuilderRichTextEditorStyles = `
  body {
    font-family: Inter, system-ui, sans-serif;
    font-size: 16px;
    line-height: 1.75;
    color: #1a1210;
    padding: 16px;
  }
  p {
    margin: 0 0 1.25rem;
    color: #6b5e54;
  }
  h1, h2, h3, h4, h5, h6 {
    font-family: "Playfair Display", Georgia, serif;
    color: #1a1210;
    font-weight: 700;
    line-height: 1.08;
    letter-spacing: -0.03em;
    margin: 0 0 1rem;
  }
  h1 { font-size: 3.75rem; }
  h2 { font-size: 3rem; }
  h3 { font-size: 2.25rem; }
  h4 { font-size: 1.75rem; }
  h5 { font-size: 1.375rem; }
  h6 {
    font-size: 1rem;
    text-transform: uppercase;
    letter-spacing: 0.24em;
  }
  ul, ol {
    margin: 0 0 1.5rem;
    padding-left: 1.5rem;
    color: #6b5e54;
  }
  li + li {
    margin-top: 0.5rem;
  }
  a {
    color: #771b34;
    text-decoration: underline;
    text-underline-offset: 0.24em;
  }
  blockquote {
    margin: 1.75rem 0;
    border-left: 3px solid #c9a96e;
    padding-left: 1rem;
    font-family: "Playfair Display", Georgia, serif;
    font-size: 1.5rem;
    line-height: 1.5;
    color: #1a1210;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    border-spacing: 0;
    font-size: 0.95em;
    line-height: 1.5;
  }
  th, td {
    border: 1px solid #ddd6d0;
    padding: 0.75rem 1rem;
    vertical-align: top;
  }
  th {
    background: #f4f0ec;
    color: #1a1210;
    font-weight: 600;
    text-align: left;
  }
  caption {
    padding-bottom: 0.75rem;
    color: #6b5e54;
    text-align: left;
  }
  img {
    max-width: 100%;
    height: auto;
    border-radius: 1rem;
  }
`

type AdminCustomPage = {
  id: string
  slug: string
  title: string
  heroImage: string
  heroDescription: string
  content: string
  isFullWidth: boolean
  showHero: boolean
  isPublished: boolean
  isHomePage: boolean
}

type Props = {
  pageId?: string
}

function isTinyMceAuxElement(target: EventTarget | null) {
  return target instanceof HTMLElement && Boolean(target.closest(".tox-tinymce-aux, .tox-silver-sink, .moxman-window, .tam-assetmanager-root"))
}

function updateBlockItems(
  items: PageBuilderItem[],
  instanceId: string,
  updater: (item: PageBuilderBlockItem) => PageBuilderBlockItem
): PageBuilderItem[] {
  return items.map((item) => {
    if (item.kind !== "block") return item
    if (item.instanceId === instanceId) return updater(item)
    if (!item.children) return item

    return {
      ...item,
      children: Object.fromEntries(
        Object.entries(item.children).map(([slotKey, slotItems]) => [slotKey, updateBlockItems(slotItems, instanceId, updater)])
      ),
    }
  })
}

function moveItem(items: PageBuilderItem[], fromIndex: number, toIndex: number) {
  if (fromIndex === toIndex) return items
  const next = [...items]
  const [moved] = next.splice(fromIndex, 1)
  next.splice(toIndex, 0, moved)
  return next
}

function clonePageBuilderItem(item: PageBuilderItem): PageBuilderItem {
  if (item.kind === "legacy-html") {
    return { ...item, instanceId: crypto.randomUUID() }
  }

  return {
    ...item,
    instanceId: crypto.randomUUID(),
    values: { ...item.values },
    children: item.children
      ? Object.fromEntries(Object.entries(item.children).map(([slotKey, slotItems]) => [slotKey, slotItems.map(clonePageBuilderItem)]))
      : undefined,
  }
}

function removeItemById(items: PageBuilderItem[], instanceId: string): PageBuilderItem[] {
  return items
    .filter((item) => item.instanceId !== instanceId)
    .map((item) => {
      if (item.kind !== "block" || !item.children) return item
      return {
        ...item,
        children: Object.fromEntries(
          Object.entries(item.children).map(([slotKey, slotItems]) => [slotKey, removeItemById(slotItems, instanceId)])
        ),
      }
    })
}

function duplicateItemById(items: PageBuilderItem[], instanceId: string): PageBuilderItem[] {
  let duplicated = false

  const recurse = (scope: PageBuilderItem[]): PageBuilderItem[] => {
    const next: PageBuilderItem[] = []

    for (const item of scope) {
      const current =
        item.kind === "block" && item.children
          ? {
              ...item,
              children: Object.fromEntries(
                Object.entries(item.children).map(([slotKey, slotItems]) => [slotKey, recurse(slotItems)])
              ),
            }
          : item

      next.push(current)
      if (!duplicated && current.instanceId === instanceId) {
        next.push(clonePageBuilderItem(current))
        duplicated = true
      }
    }

    return next
  }

  return recurse(items)
}

function moveItemById(items: PageBuilderItem[], instanceId: string, direction: "up" | "down"): PageBuilderItem[] {
  const recurse = (scope: PageBuilderItem[]): PageBuilderItem[] => {
    const index = scope.findIndex((item) => item.instanceId === instanceId)
    if (index >= 0) {
      const nextIndex = direction === "up" ? index - 1 : index + 1
      if (nextIndex < 0 || nextIndex >= scope.length) return scope
      return moveItem(scope, index, nextIndex)
    }

    return scope.map((item) => {
      if (item.kind !== "block" || !item.children) return item
      return {
        ...item,
        children: Object.fromEntries(
          Object.entries(item.children).map(([slotKey, slotItems]) => [slotKey, recurse(slotItems)])
        ),
      }
    })
  }

  return recurse(items)
}

function insertItemIntoGridSlot(
  items: PageBuilderItem[],
  gridInstanceId: string,
  slotKey: string,
  newItem: PageBuilderItem
): PageBuilderItem[] {
  return insertItemIntoGridSlotAtIndex(items, gridInstanceId, slotKey, newItem, null)
}

function insertItemIntoGridSlotAtIndex(
  items: PageBuilderItem[],
  gridInstanceId: string,
  slotKey: string,
  newItem: PageBuilderItem,
  index: number | null
): PageBuilderItem[] {
  return items.map((item) => {
    if (item.kind !== "block") return item
    if (item.instanceId === gridInstanceId) {
      const children = normalizeGridChildren(item.children, Number.parseInt(item.values.areaCount || "2", 10) || 2)
      const slotItems = [...(children[slotKey] || [])]
      if (index == null || index < 0 || index > slotItems.length) {
        slotItems.push(newItem)
      } else {
        slotItems.splice(index, 0, newItem)
      }
      return {
        ...item,
        children: {
          ...children,
          [slotKey]: slotItems,
        },
      }
    }
    if (!item.children) return item
    return {
      ...item,
      children: Object.fromEntries(
        Object.entries(item.children).map(([childSlotKey, slotItems]) => [
          childSlotKey,
          insertItemIntoGridSlotAtIndex(slotItems, gridInstanceId, slotKey, newItem, index),
        ])
      ),
    }
  })
}

function findBlockItem(items: PageBuilderItem[], instanceId: string): PageBuilderBlockItem | null {
  for (const item of items) {
    if (item.kind !== "block") continue
    if (item.instanceId === instanceId) return item
    if (item.children) {
      const found = findBlockItem(Object.values(item.children).flat(), instanceId)
      if (found) return found
    }
  }

  return null
}

function renderBlockPreview(
  item: PageBuilderBlockItem,
  products: Product[],
  collections: Collection[],
  pageTitle: string,
  productsPerRow: 3 | 4 | 5
) {
  const values = item.values

  if (item.blockId === GRID_SECTION_BLOCK_ID) {
    return null
  }

  if (item.blockId === "home-hero") {
    return (
      <HeroSection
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

  if (item.blockId === "editorial-hero") {
    return (
      <EditorialHeroSection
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

  if (item.blockId === "home-marquee-banner") {
    return <MarqueeBanner items={(values.items || "").split("\n").map((item) => item.trim()).filter(Boolean)} />
  }
  if (item.blockId === "home-collections") {
    return (
      <CollectionsShowcaseSection
        collections={selectAndOrderBySlugs(collections, values.collectionOrder)}
        eyebrow={values.eyebrow || undefined}
        title={values.title || undefined}
        description={values.description || undefined}
      />
    )
  }
  if (item.blockId === "home-featured-products") {
    return <FeaturedProductsSection products={products.filter((product) => product.isFeatured)} eyebrow={values.eyebrow || undefined} title={values.title || undefined} buttonLabel={values.buttonLabel || undefined} buttonUrl={values.buttonUrl || undefined} />
  }
  if (item.blockId === "home-about") {
    return (
      <AboutSection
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
  if (item.blockId === "home-wedding-cta") {
    return (
      <WeddingCta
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
  if (item.blockId === "home-testimonials") {
    return (
      <TestimonialsSection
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
  if (item.blockId === "home-newsletter") {
    return (
      <NewsletterSection
        shopName={pageTitle || "Your Store"}
        eyebrow={values.eyebrow || undefined}
        title={values.title || undefined}
        description={values.description || undefined}
        buttonLabel={values.buttonLabel || undefined}
        disclaimer={values.disclaimer || undefined}
      />
    )
  }
  if (item.blockId === "contact-section") {
    return (
      <ContactSection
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
  if (item.blockId === "text-section") return <PageTextSection values={values} />
  if (item.blockId === "text-component") return <PageTextComponent values={values} />
  if (item.blockId === "image-component") return <PageImageComponent values={values} />
  if (item.blockId === "google-map-component") return <PageGoogleMapComponent values={values} editorPreview />
  if (item.blockId === "shop-with-filters") return <ShopPageClient products={products} productsPerRow={productsPerRow} />
  if (item.blockId === "featured-showcase-grid") {
    const count = Math.max(2, Math.min(4, Number.parseInt(values.productCount || "4", 10) || 4))
    const filtered = filterFeaturedGridProducts(products, values)

    return (
      <FeaturedProductsSection
        products={filtered.slice(0, count)}
        eyebrow={values.eyebrow || "Featured"}
        title={values.title || "New Arrivals"}
        buttonLabel={values.buttonLabel || "View All Products"}
        buttonUrl={values.buttonUrl || "/shop"}
      />
    )
  }

  return null
}

function renderField(
  field: PageBuilderField,
  value: string,
  onChange: (next: string) => void,
  buttonLabels: { moveUp: string; moveDown: string }
) {
  if (field.type === "textarea") {
    return (
      <textarea
        className="min-h-[96px] w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
        placeholder={field.placeholder}
        rows={field.rows ?? 4}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    )
  }

  if (field.type === "richtext") {
    return (
      <div className="overflow-hidden rounded-lg border border-border bg-background">
        <TinyMCEEditor
          apiKey={process.env.NEXT_PUBLIC_TINYMCE_API_KEY || "no-api-key"}
          value={value}
          onEditorChange={onChange}
          init={{
            min_height: 320,
            menubar: false,
            plugins: [
              "advlist",
              "autolink",
              "autoresize",
              "lists",
              "link",
              "image",
              "charmap",
              "preview",
              "searchreplace",
              "visualblocks",
              "code",
              "fullscreen",
              "insertdatetime",
              "table",
              "wordcount",
            ],
            toolbar:
              "undo redo | blocks | bold italic underline | alignleft aligncenter alignright | bullist numlist blockquote | link image table | removeformat code",
            resize: true,
            autoresize_bottom_margin: 16,
            content_style: pageBuilderRichTextEditorStyles,
          }}
        />
      </div>
    )
  }

  if (field.type === "color") {
    return (
      <div className="flex items-center gap-2">
        <input
          type="color"
          className="h-10 w-14 cursor-pointer rounded-lg border border-border bg-background p-1"
          value={/^#[0-9a-f]{6}$/i.test(value) ? value : "#faf8f5"}
          onChange={(event) => onChange(event.target.value)}
        />
        <input
          className="h-10 min-w-0 flex-1 rounded-lg border border-border bg-background px-3 text-sm"
          placeholder="#faf8f5"
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      </div>
    )
  }

  if (field.type === "selectbox") {
    return (
      <div className="relative">
        <select
          className="h-10 w-full appearance-none rounded-lg border border-border bg-background px-3 pr-9 text-sm"
          value={value}
          onChange={(event) => onChange(event.target.value)}
        >
          {field.items.map((item) => (
            <option key={item.value} value={item.value}>
              {item.text}
            </option>
          ))}
        </select>
        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      </div>
    )
  }

  if (field.type === "imagepicker") {
    return <ImagePickerDialog value={value} items={field.items} onChange={onChange} />
  }

  if (field.type === "orderlist") {
    const savedOrder = value.split(",").filter(Boolean)
    const availableValues = new Set(field.items.map((item) => item.value))
    const orderedValues = [
      ...savedOrder.filter((item) => availableValues.has(item)),
      ...field.items.map((item) => item.value).filter((item) => !savedOrder.includes(item)),
    ]
    const labels = new Map(field.items.map((item) => [item.value, item.text]))

    const move = (index: number, direction: -1 | 1) => {
      const target = index + direction
      if (target < 0 || target >= orderedValues.length) return
      const next = [...orderedValues]
      ;[next[index], next[target]] = [next[target], next[index]]
      onChange(next.join(","))
    }

    const toggle = (item: string) => {
      const selected = savedOrder.includes(item)
      if (selected && savedOrder.length === 1) return
      onChange((selected ? savedOrder.filter((entry) => entry !== item) : [...savedOrder, item]).join(","))
    }

    return (
      <div className="space-y-2 rounded-lg border border-border bg-background p-2">
        {orderedValues.map((item, index) => (
          <div key={item} className="flex items-center gap-2 rounded-md bg-muted/50 px-3 py-2 text-sm">
            <input type="checkbox" checked={savedOrder.includes(item)} onChange={() => toggle(item)} aria-label={`Show ${labels.get(item) || item}`} />
            <span className="min-w-0 flex-1 truncate">{labels.get(item) || item}</span>
            <Button type="button" size="icon-sm" variant="ghost" disabled={!savedOrder.includes(item) || index === 0} onClick={() => move(index, -1)} aria-label={buttonLabels.moveUp}><ChevronUp /></Button>
            <Button type="button" size="icon-sm" variant="ghost" disabled={!savedOrder.includes(item) || index === orderedValues.length - 1} onClick={() => move(index, 1)} aria-label={buttonLabels.moveDown}><ChevronDown /></Button>
          </div>
        ))}
      </div>
    )
  }

  if (field.type === "checkbox") {
    return (
      <label className="flex h-10 items-center gap-2 rounded-lg border border-border bg-background px-3 text-sm">
        <input type="checkbox" checked={value === "true"} onChange={(event) => onChange(event.target.checked ? "true" : "false")} />
        {field.label}
      </label>
    )
  }

  return (
    <input
      className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm"
      placeholder={field.placeholder}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  )
}

export function AdminPageEditorScreen({ pageId }: Props) {
  const ta = useTranslations("admin")
  const router = useRouter()
  const [form, setForm] = useState<AdminCustomPage>({
    id: "",
    slug: "",
    title: "",
    heroImage: "",
    heroDescription: "",
    content: "",
    isFullWidth: false,
    showHero: true,
    isPublished: false,
    isHomePage: false,
  })
  const [loading, setLoading] = useState(Boolean(pageId))
  const [saving, setSaving] = useState(false)
  const [mediaImages, setMediaImages] = useState<MediaImageOption[]>([])
  const [collections, setCollections] = useState<CollectionOption[]>([])
  const [collectionPreviewData, setCollectionPreviewData] = useState<Collection[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [productsPerRow, setProductsPerRow] = useState<3 | 4 | 5>(3)
  const [blocks, setBlocks] = useState<PageBuilderItem[]>([])
  const [slugTouched, setSlugTouched] = useState(Boolean(pageId))
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [editingBlockId, setEditingBlockId] = useState<string | null>(null)
  const [draggingBlockId, setDraggingBlockId] = useState<string | null>(null)
  const [activeDropZoneKey, setActiveDropZoneKey] = useState<string | null>(null)

  const definitions = useMemo(() => getPageBuilderDefinitions(mediaImages, collections), [mediaImages, collections])
  const definitionsById = useMemo(() => new Map(definitions.map((definition) => [definition.id, definition])), [definitions])

  useEffect(() => {
    const allowTinyMceAuxFocus = (event: FocusEvent) => {
      const target = event.target
      if (!(target instanceof HTMLElement)) return

      if (target.closest(".tox-tinymce-aux, .tox-silver-sink, .moxman-window, .tam-assetmanager-root")) {
        event.stopImmediatePropagation()
      }
    }

    document.addEventListener("focusin", allowTinyMceAuxFocus, true)
    return () => {
      document.removeEventListener("focusin", allowTinyMceAuxFocus, true)
    }
  }, [])

  useEffect(() => {
    void (async () => {
      const [mediaResponse, collectionsResponse, productsResponse, companyResponse] = await Promise.all([
        fetch("/api/admin/uploads", { cache: "no-store" }).catch(() => null),
        fetch("/api/admin/collections", { cache: "no-store" }).catch(() => null),
        fetch("/api/products", { cache: "no-store" }).catch(() => null),
        fetch("/api/company", { cache: "no-store" }).catch(() => null),
      ])

      if (mediaResponse?.ok) {
        const mediaData = (await mediaResponse.json().catch(() => null)) as { items?: MediaImageOption[] } | null
        setMediaImages(Array.isArray(mediaData?.items) ? mediaData.items : [])
      }

      if (collectionsResponse?.ok) {
        const data = (await collectionsResponse.json().catch(() => null)) as {
          collections?: Array<{ slug: string; title: string }>
        } & { collections?: Collection[] } | null

        const collectionList = Array.isArray(data?.collections) ? data.collections : []
        setCollections(collectionList.map((collection) => ({ slug: collection.slug, title: collection.title })))
        setCollectionPreviewData(collectionList)
      }

      if (productsResponse?.ok) {
        const data = (await productsResponse.json().catch(() => null)) as { products?: Product[] } | null
        setProducts(Array.isArray(data?.products) ? data.products : [])
      }

      if (companyResponse?.ok) {
        const data = (await companyResponse.json().catch(() => null)) as { settings?: { productsPerRow?: 3 | 4 | 5 } } | null
        setProductsPerRow(data?.settings?.productsPerRow || 3)
      }

      if (!pageId) {
        setLoading(false)
        return
      }

      const pageResponse = await fetch(`/api/admin/pages/${pageId}`, { cache: "no-store" }).catch(() => null)
      setLoading(false)
      if (!pageResponse?.ok) {
        toast.error(ta("pageLoadFailed"))
        return
      }

      const pageData = (await pageResponse.json().catch(() => null)) as { page?: AdminCustomPage } | null
      if (!pageData?.page) {
        toast.error(ta("pageNotFound"))
        return
      }

      setForm(pageData.page)
      setBlocks(buildPageBuilderItemsFromContent(pageData.page.content || ""))
    })()
  }, [pageId, ta])

  function handleTitleChange(value: string) {
    setForm((prev) => ({
      ...prev,
      title: value,
      slug: slugTouched ? prev.slug : slugify(value),
    }))
  }

  function insertBlock(blockId: string, index = blocks.length) {
    const definition = definitionsById.get(blockId)
    if (!definition) return
    const nextItem = createPageBuilderItem(definition)

    const next = [...blocks]
    next.splice(index, 0, nextItem)
    setBlocks(next)
  }

  function handlePaletteDragStart(event: React.DragEvent<HTMLElement>, blockId: string) {
    event.dataTransfer.setData("text/page-builder-block-id", blockId)
    event.dataTransfer.effectAllowed = "copy"
    setDraggingBlockId(blockId)
  }

  function getDraggedBlockId(event: React.DragEvent<HTMLElement>) {
    return event.dataTransfer.getData("text/page-builder-block-id")
  }

  function handleCanvasDrop(event: React.DragEvent<HTMLDivElement>) {
    event.preventDefault()
    const blockId = getDraggedBlockId(event)
    if (!blockId) return
    insertBlock(blockId)
    setDraggingBlockId(null)
    setActiveDropZoneKey(null)
  }

  function handleCanvasInsertDrop(event: React.DragEvent<HTMLElement>, index: number) {
    event.preventDefault()
    event.stopPropagation()
    const blockId = getDraggedBlockId(event)
    if (!blockId) return
    insertBlock(blockId, index)
    setDraggingBlockId(null)
    setActiveDropZoneKey(null)
  }

  function handleGridAreaDrop(event: React.DragEvent<HTMLDivElement>, gridInstanceId: string, slotKey: string) {
    event.preventDefault()
    event.stopPropagation()
    const blockId = getDraggedBlockId(event)
    if (!blockId) return
    const definition = definitionsById.get(blockId)
    if (!definition) return
    setBlocks((prev) => insertItemIntoGridSlot(prev, gridInstanceId, slotKey, createPageBuilderItem(definition)))
    setDraggingBlockId(null)
    setActiveDropZoneKey(null)
  }

  function handleGridAreaInsertDrop(
    event: React.DragEvent<HTMLElement>,
    gridInstanceId: string,
    slotKey: string,
    index: number
  ) {
    event.preventDefault()
    event.stopPropagation()
    const blockId = getDraggedBlockId(event)
    if (!blockId) return
    const definition = definitionsById.get(blockId)
    if (!definition) return
    setBlocks((prev) => insertItemIntoGridSlotAtIndex(prev, gridInstanceId, slotKey, createPageBuilderItem(definition), index))
    setDraggingBlockId(null)
    setActiveDropZoneKey(null)
  }

  function moveBlock(instanceId: string, direction: "up" | "down") {
    setBlocks((prev) => moveItemById(prev, instanceId, direction))
  }

  function duplicateBlock(instanceId: string) {
    setBlocks((prev) => duplicateItemById(prev, instanceId))
  }

  async function savePage() {
    setSaving(true)

    const payload = {
      ...(pageId ? { id: pageId } : {}),
      title: form.title,
      slug: form.slug || slugify(form.title),
      heroImage: form.heroImage,
      heroDescription: form.heroDescription,
      content: serializePageBuilderItems(blocks, definitionsById),
      isFullWidth: form.isFullWidth,
      showHero: form.showHero,
      isPublished: form.isPublished,
      isHomePage: form.isHomePage,
    }

    const response = await fetch("/api/admin/pages", {
      method: pageId ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }).catch(() => null)

    setSaving(false)
    if (!response?.ok) {
      const data = (await response?.json?.().catch(() => null)) as { error?: string } | null
      toast.error(data?.error || "Failed to save page.")
      return
    }

    const data = (await response.json().catch(() => null)) as { id?: string } | null
    toast.success(ta("pageSaved"))
    if (!pageId && data?.id) {
      router.push(`/admin/pages/${data.id}/edit`)
    }
  }

  async function deletePage() {
    if (!pageId) return
    const response = await fetch("/api/admin/pages", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pageId }),
    }).catch(() => null)
    if (!response?.ok) {
      toast.error(ta("pageDeleteFailed"))
      return
    }
    router.push("/admin/pages")
  }

  const editingItem =
    editingBlockId === null
      ? null
      : findBlockItem(blocks, editingBlockId)

  const editingDefinition = editingItem ? definitionsById.get(editingItem.blockId) ?? null : null

  function renderInsertDropZone(
    key: string,
    onDrop: (event: React.DragEvent<HTMLElement>) => void,
    emptyLabel?: string
  ) {
    const isDragging = Boolean(draggingBlockId)
    const isActive = activeDropZoneKey === key
    const hasEmptyState = Boolean(emptyLabel)

    return (
      <div
        key={key}
        className={`group/drop transition-all ${isDragging ? (hasEmptyState ? "" : "-my-5 py-5") : "py-0"}`}
        onDragEnter={(event) => {
          event.preventDefault()
          event.stopPropagation()
          setActiveDropZoneKey(key)
        }}
        onDragOver={(event) => {
          event.preventDefault()
          event.stopPropagation()
          event.dataTransfer.dropEffect = "copy"
          if (activeDropZoneKey !== key) {
            setActiveDropZoneKey(key)
          }
        }}
        onDragLeave={(event) => {
          event.preventDefault()
          event.stopPropagation()
          const relatedTarget = event.relatedTarget
          if (relatedTarget instanceof Node && event.currentTarget.contains(relatedTarget)) return
          if (activeDropZoneKey === key) {
            setActiveDropZoneKey(null)
          }
        }}
        onDrop={onDrop}
      >
        <div
          className={`overflow-hidden rounded-xl border-dashed text-center text-sm text-muted-foreground transition-all duration-150 ${
            !isDragging
              ? "pointer-events-none max-h-0 border-transparent py-0 opacity-0"
              : isActive
                ? "max-h-24 border border-primary/50 bg-primary/5 px-4 py-6 opacity-100"
                : hasEmptyState
                  ? "max-h-20 border border-border/60 bg-background/50 px-4 py-6 opacity-100"
                  : "max-h-10 border border-dashed border-border/60 bg-background/30 px-2 py-3 opacity-100"
          }`}
        >
          {isActive || hasEmptyState ? emptyLabel || ta("dropComponentHere") : <span className="sr-only">{ta("dropComponentHere")}</span>}
        </div>
      </div>
    )
  }

  function renderCanvasItems(
    items: PageBuilderItem[],
    level = 0,
    scope?: { gridInstanceId: string; slotKey: string }
  ): ReactNode {
    const content: ReactNode[] = []

    const renderScopeDropZone = (index: number, emptyLabel?: string) => {
      if (scope) {
        content.push(
          renderInsertDropZone(
            `${scope.gridInstanceId}-${scope.slotKey}-drop-${index}`,
            (event) => handleGridAreaInsertDrop(event, scope.gridInstanceId, scope.slotKey, index),
            emptyLabel
          )
        )
        return
      }

      content.push(
        renderInsertDropZone(
          `root-drop-${index}`,
          (event) => handleCanvasInsertDrop(event, index),
          emptyLabel
        )
      )
    }

    renderScopeDropZone(0, items.length === 0 ? ta("dragComponentHere") : undefined)

    items.forEach((item, index) => {
      const definition = item.kind === "block" ? definitionsById.get(item.blockId) ?? null : null
      const isGrid = item.kind === "block" && item.blockId === GRID_SECTION_BLOCK_ID
      const gridChildren =
        isGrid && item.kind === "block"
          ? normalizeGridChildren(item.children, Number.parseInt(item.values.areaCount || "2", 10) || 2)
          : null

      content.push(
        <div key={item.instanceId} className="group relative space-y-3">
          <article
            className={`relative overflow-hidden rounded-2xl border border-border bg-background shadow-sm transition duration-150 ${
              level > 0 ? "ring-1 ring-border/50" : ""
            }`}
          >
            {item.kind === "legacy-html" ? (
              <div className="p-4">
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                  This page still contains legacy HTML from the old editor. It will be preserved on save, but this builder does not edit raw HTML anymore.
                </div>
                <textarea
                  readOnly
                  value={item.html}
                  className="mt-3 min-h-[140px] w-full rounded-xl border border-border bg-secondary/20 px-3 py-2 text-xs"
                />
              </div>
            ) : (
              <>
                <div className="bg-white">
                  <PageBlockBackground color={item.values.backgroundColor}>
                    {renderBlockPreview(item, products, collectionPreviewData, form.title, productsPerRow)}
                  </PageBlockBackground>
                </div>

                {isGrid && gridChildren ? (
                  <div className="bg-secondary/10 p-2">
                    <div className="grid gap-2 md:grid-cols-2">
                      {Object.entries(gridChildren).map(([slotKey, slotItems], slotIndex) => {
                        return (
                          <div
                            key={slotKey}
                            className="rounded-xl border border-border bg-background p-1.5"
                            onDragOver={(event) => {
                              event.preventDefault()
                              event.dataTransfer.dropEffect = "copy"
                            }}
                            onDrop={(event) => handleGridAreaDrop(event, item.instanceId, slotKey)}
                          >
                            {slotItems.length > 0 ? (
                              <div className="space-y-3">
                                {renderCanvasItems(slotItems, level + 1, { gridInstanceId: item.instanceId, slotKey })}
                              </div>
                            ) : (
                              renderCanvasItems([], level + 1, { gridInstanceId: item.instanceId, slotKey })
                            )}
                          </div>
                        )
                      })}
                    </div>
                  </div>
                ) : null}
              </>
            )}

          </article>

          <div className="pointer-events-none absolute inset-y-0 -right-3 z-10 opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100">
            <div className="pointer-events-auto sticky top-1/2 flex -translate-y-1/2 flex-col gap-1 rounded-xl border border-border bg-background/95 p-1 shadow-lg backdrop-blur">
              <Button variant="ghost" size="icon-sm" onClick={() => moveBlock(item.instanceId, "up")} aria-label={ta("moveSectionUp")}>
                <ChevronUp className="h-4 w-4" />
              </Button>
              <Button variant="ghost" size="icon-sm" onClick={() => moveBlock(item.instanceId, "down")} aria-label={ta("moveSectionDown")}>
                <ChevronDown className="h-4 w-4" />
              </Button>
              {item.kind === "block" && definition && definition.fields.length ? (
                <Button variant="ghost" size="icon-sm" onClick={() => setEditingBlockId(item.instanceId)} aria-label={ta("editSection")}>
                  <Pencil className="h-4 w-4" />
                </Button>
              ) : null}
              <Button variant="ghost" size="icon-sm" onClick={() => duplicateBlock(item.instanceId)} aria-label={ta("duplicateSection")}>
                <Copy className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => {
                  setBlocks((prev) => removeItemById(prev, item.instanceId))
                  if (editingBlockId === item.instanceId) setEditingBlockId(null)
                }}
                aria-label={ta("deleteSection")}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
      )

      renderScopeDropZone(index + 1)
    })

    return content
  }

  return (
    <main className="-m-4 h-[calc(100%+2rem)] overflow-hidden bg-secondary/20 pb-16 sm:-m-6 sm:h-[calc(100%+3rem)] md:pb-0 lg:-m-8 lg:h-[calc(100%+4rem)]">
      <section className="relative flex h-full w-full p-1">
        <div className={`flex min-h-0 min-w-0 flex-1 flex-col ${settingsOpen ? "md:pr-[332px]" : ""}`}>
          <div className="mb-1 flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <Button variant="ghost" size="icon" asChild className="shrink-0 text-muted-foreground hover:text-foreground">
                <Link href="/admin/pages" aria-label={ta("backToPages")}>
                  <ArrowLeft className="h-4 w-4" />
                </Link>
              </Button>
              <div className="hidden h-5 w-px bg-border md:block" />
              <input
                className="h-9 min-w-0 flex-1 rounded-lg border border-border bg-background px-3 text-sm font-semibold text-foreground"
                placeholder={pageId ? ta("untitledPage") : ta("newPage")}
                value={form.title}
                onChange={(e) => handleTitleChange(e.target.value)}
              />
            </div>
            <div className="hidden flex-wrap gap-1.5 md:flex">
              <Button variant="outline" onClick={() => setSettingsOpen((prev) => !prev)}>
                <Settings2 className="mr-2 h-4 w-4" />
                {settingsOpen ? ta("hideSettings") : ta("showSettings")}
              </Button>
              {form.slug ? (
                <Button variant="outline" asChild>
                  <Link href={`/${form.slug}`} target="_blank">
                    <ExternalLink className="mr-2 h-4 w-4" />
                    Open Page
                  </Link>
                </Button>
              ) : null}
              {pageId ? (
                <Button variant="destructive" onClick={() => void deletePage()}>
                  <Trash2 className="mr-2 h-4 w-4" />
                  Delete
                </Button>
              ) : null}
              <Button onClick={() => void savePage()} disabled={saving || !form.title.trim() || !form.slug.trim()}>
                <Save className="mr-2 h-4 w-4" />
                {saving ? "Saving..." : "Save Page"}
              </Button>
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="icon" className="shrink-0 md:hidden" aria-label={ta("pageActions")}>
                  <MoreVertical className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => setSettingsOpen((prev) => !prev)}>
                  <Settings2 />
                  {settingsOpen ? ta("hideSettings") : ta("showSettings")}
                </DropdownMenuItem>
                {form.slug ? (
                  <DropdownMenuItem asChild>
                    <Link href={`/${form.slug}`} target="_blank"><ExternalLink />{ta("openPage")}</Link>
                  </DropdownMenuItem>
                ) : null}
                {pageId ? (
                  <DropdownMenuItem variant="destructive" onSelect={() => void deletePage()}>
                    <Trash2 />Delete
                  </DropdownMenuItem>
                ) : null}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          <div className="fixed inset-x-3 bottom-3 z-50 rounded-2xl border border-border bg-background/95 p-2 shadow-xl backdrop-blur md:hidden">
            <Button className="w-full" onClick={() => void savePage()} disabled={saving || !form.title.trim() || !form.slug.trim()}>
              <Save className="mr-2 h-4 w-4" />
              {saving ? "Saving..." : "Save Page"}
            </Button>
          </div>

          <div className="min-h-0 flex-1 overflow-hidden border border-border bg-card">
            <div className="grid h-full min-h-0 grid-cols-[240px_minmax(0,1fr)]">
              <aside className="min-h-0 overflow-y-auto border-r border-border bg-background p-2.5">
                <div className="mb-3">
                  <p className="text-sm font-semibold text-foreground">{ta("components")}</p>
                  <p className="text-xs text-muted-foreground">{ta("componentDragHelp")}</p>
                </div>
                <div className="space-y-2">
                  {definitions.map((definition) => (
                    <div
                      key={definition.id}
                      role="button"
                      tabIndex={0}
                      draggable
                      onDragStart={(event) => handlePaletteDragStart(event, definition.id)}
                      onDragEnd={() => {
                        setDraggingBlockId(null)
                        setActiveDropZoneKey(null)
                      }}
                      onClick={() => insertBlock(definition.id)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault()
                          insertBlock(definition.id)
                        }
                      }}
                      className="flex w-full items-center justify-between rounded-lg border border-border bg-card px-2.5 py-2 text-left transition hover:border-primary hover:bg-secondary/40"
                    >
                      <div>
                        <p className="text-sm font-medium text-foreground">{definition.label}</p>
                        <p className="text-xs text-muted-foreground">{definition.fields.length ? ta("editableBlock") : ta("presetSection")}</p>
                      </div>
                      <Plus className="h-4 w-4 text-muted-foreground" />
                    </div>
                  ))}
                </div>
              </aside>

              <div
                className="min-h-0 overflow-y-auto bg-secondary/20 p-3"
                onDragOver={(event) => {
                  event.preventDefault()
                  event.dataTransfer.dropEffect = "copy"
                }}
                onDrop={handleCanvasDrop}
              >
                {loading ? (
                  <div className="rounded-xl border border-border bg-background p-4 text-sm text-muted-foreground">{ta("loadingPageBuilder")}</div>
                ) : (
                  <div className="mx-auto max-w-6xl space-y-3">
                    {blocks.length === 0 ? (
                      <div className="rounded-2xl border border-dashed border-border bg-background p-10 text-center">
                        <p className="text-sm font-medium text-foreground">{ta("startBuildingPage")}</p>
                        <p className="mt-1 text-sm text-muted-foreground">{ta("emptyPageHelp")}</p>
                      </div>
                    ) : null}

                    {renderCanvasItems(blocks)}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {settingsOpen ? (
          <aside className="absolute inset-y-0 right-0 z-40 w-full overflow-hidden border-l border-border bg-background/95 md:w-[320px]">
            <div className="flex h-full min-h-0 flex-col">
              <div className="flex items-center justify-between border-b border-border px-3 py-2.5">
                <div>
                  <p className="text-sm font-medium text-foreground">{ta("pageSettings")}</p>
                  <p className="text-xs text-muted-foreground">{ta("pageSettingsHelp")}</p>
                </div>
                <button
                  type="button"
                  className="rounded-md p-1 text-muted-foreground transition hover:bg-secondary hover:text-foreground"
                  onClick={() => setSettingsOpen(false)}
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
              <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">{ta("slug")}</label>
                  <input
                    className="h-10 w-full rounded-xl border border-border px-3 text-sm"
                    placeholder="page-slug"
                    value={form.slug}
                    onChange={(e) => {
                      setSlugTouched(true)
                      setForm((prev) => ({ ...prev, slug: slugify(e.target.value) }))
                    }}
                  />
                </div>

                <label className="flex h-10 items-center gap-2 rounded-xl border border-border px-3 text-sm text-foreground">
                  <input
                    type="checkbox"
                    checked={form.isPublished}
                    onChange={(e) => setForm((prev) => ({ ...prev, isPublished: e.target.checked }))}
                  />
                  Published
                </label>
                <label className="flex h-10 items-center gap-2 rounded-xl border border-border px-3 text-sm text-foreground">
                  <input
                    type="checkbox"
                    checked={form.isHomePage}
                    onChange={(e) => setForm((prev) => ({ ...prev, isHomePage: e.target.checked }))}
                  />
                  Use as homepage
                </label>
                <label className="flex h-10 items-center gap-2 rounded-xl border border-border px-3 text-sm text-foreground">
                  <input
                    type="checkbox"
                    checked={form.showHero}
                    onChange={(e) => setForm((prev) => ({ ...prev, showHero: e.target.checked }))}
                  />
                  Show page hero section
                </label>
                <label className="flex h-10 items-center gap-2 rounded-xl border border-border px-3 text-sm text-foreground">
                  <input
                    type="checkbox"
                    checked={form.isFullWidth}
                    onChange={(e) => setForm((prev) => ({ ...prev, isFullWidth: e.target.checked }))}
                  />
                  Full width page
                </label>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">{ta("heroDescription")}</label>
                  <textarea
                    className="min-h-[80px] w-full rounded-xl border border-border px-3 py-2 text-sm"
                    placeholder={ta("shortHeroDescription")}
                    value={form.heroDescription}
                    onChange={(e) => setForm((prev) => ({ ...prev, heroDescription: e.target.value }))}
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">{ta("heroImage")}</label>
                  <ImagePickerDialog
                    value={form.heroImage}
                    items={[{ text: "No image", value: "" }, ...mediaImages.map((image) => ({ text: image.name || image.id, value: image.url }))]}
                    onChange={(heroImage) => setForm((prev) => ({ ...prev, heroImage }))}
                    trigger={
                      <button type="button" className="group relative block aspect-[4/5] w-full overflow-hidden rounded-xl border border-border bg-muted">
                        {form.heroImage ? <Image src={form.heroImage} alt={form.title || ta("heroImage")} fill className="object-cover" sizes="320px" /> : <span className="flex h-full items-center justify-center text-sm text-muted-foreground">{ta("noHeroImage")}</span>}
                        <span className="absolute inset-0 flex items-center justify-center bg-black/0 text-sm font-medium text-white opacity-0 transition group-hover:bg-black/50 group-hover:opacity-100 group-focus-visible:bg-black/50 group-focus-visible:opacity-100">
                          Change image
                        </span>
                      </button>
                    }
                  />
                </div>
              </div>
            </div>
          </aside>
        ) : null}

        <Dialog modal={false} open={Boolean(editingItem && editingDefinition)} onOpenChange={(open) => !open && setEditingBlockId(null)}>
          <DialogContent
            className="!inset-3 !left-3 !top-3 !right-3 !bottom-3 !flex !h-auto !w-auto !max-w-none !translate-x-0 !translate-y-0 !gap-0 flex-col overflow-hidden rounded-2xl p-0"
            onInteractOutside={(event) => {
              if (isTinyMceAuxElement(event.target)) {
                event.preventDefault()
              }
            }}
            onFocusOutside={(event) => {
              if (isTinyMceAuxElement(event.target)) {
                event.preventDefault()
              }
            }}
          >
            <DialogHeader className="shrink-0 border-b border-border px-6 py-4 pr-14">
              <DialogTitle>{editingDefinition?.label ?? ta("editSection")}</DialogTitle>
            </DialogHeader>

            {editingItem && editingDefinition ? (
              <div className="min-h-0 flex-1 overflow-y-auto bg-card/40 p-5">
                <div className="grid gap-3 md:grid-cols-2">
                  {editingDefinition.fields.map((field) => (
                    <div key={field.name} className={field.type === "textarea" || field.type === "richtext" ? "md:col-span-2" : ""}>
                      {field.type !== "checkbox" ? (
                        <label className="mb-1 block text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">
                          {field.label}
                        </label>
                      ) : null}
                      {renderField(field, editingItem.values[field.name] ?? editingDefinition.initialData[field.name] ?? "", (next) => {
                        setBlocks((prev) =>
                          updateBlockItems(prev, editingItem.instanceId, (entry) => ({
                            ...entry,
                            values: { ...entry.values, [field.name]: next },
                            children:
                              entry.blockId === GRID_SECTION_BLOCK_ID && field.name === "areaCount"
                                ? normalizeGridChildren(entry.children, Number.parseInt(next || "2", 10) || 2)
                                : entry.children,
                          }))
                        )
                      }, { moveUp: ta("moveUp"), moveDown: ta("moveDown") })}
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </DialogContent>
        </Dialog>
      </section>
    </main>
  )
}
