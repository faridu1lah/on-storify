import { parsePageContent } from "@/lib/page-block-parser"

export type MediaImageOption = {
  id: string
  url: string
  name: string
}

export type CollectionOption = {
  slug: string
  title: string
}

export type BlockValues = Record<string, string>

export type PageBuilderField =
  | { type: "input"; name: string; label: string; placeholder?: string }
  | { type: "color"; name: string; label: string }
  | { type: "textarea"; name: string; label: string; placeholder?: string; rows?: number }
  | { type: "richtext"; name: string; label: string }
  | { type: "selectbox"; name: string; label: string; items: Array<{ text: string; value: string }> }
  | { type: "imagepicker"; name: string; label: string; items: Array<{ text: string; value: string }> }
  | { type: "orderlist"; name: string; label: string; items: Array<{ text: string; value: string }> }
  | { type: "checkbox"; name: string; label: string }

export type PageBuilderDefinition = {
  id: string
  label: string
  title: string
  fields: PageBuilderField[]
  initialData: BlockValues
  placeholder: (values: BlockValues) => string
}

export type PageBuilderBlockItem = {
  instanceId: string
  kind: "block"
  blockId: string
  values: BlockValues
  children?: Record<string, PageBuilderItem[]>
}

export type PageBuilderItem =
  | PageBuilderBlockItem
  | { instanceId: string; kind: "legacy-html"; html: string }

export const GRID_SECTION_BLOCK_ID = "grid-section"

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;")
}

function encodeValues(values: BlockValues) {
  return encodeURIComponent(JSON.stringify(values))
}

function decodeValues(value: string) {
  try {
    return JSON.parse(decodeURIComponent(value)) as unknown
  } catch {
    return null
  }
}

function createGridSlotKey(index: number) {
  return `slot-${index + 1}`
}

function parseAreaCount(value: string | undefined) {
  const parsed = Number.parseInt(value || "2", 10)
  if (!Number.isFinite(parsed)) return 2
  return Math.max(2, Math.min(6, parsed))
}

export function createGridChildren(areaCount: number) {
  return Object.fromEntries(Array.from({ length: areaCount }, (_, index) => [createGridSlotKey(index), [] as PageBuilderItem[]]))
}

export function normalizeGridChildren(
  children: Record<string, PageBuilderItem[]> | undefined,
  areaCount: number
) {
  const next = createGridChildren(areaCount)
  if (!children) return next

  for (const [slotKey, slotItems] of Object.entries(children)) {
    if (!(slotKey in next)) continue
    next[slotKey] = slotItems
  }

  return next
}

function sanitizeNestedPageBuilderItems(value: unknown): PageBuilderItem[] {
  if (!Array.isArray(value)) return []

  return value.flatMap<PageBuilderItem>((entry): PageBuilderItem[] => {
    if (!entry || typeof entry !== "object") return []

    const record = entry as Record<string, unknown>
    if (record.kind === "legacy-html" && typeof record.html === "string") {
      return [{ instanceId: crypto.randomUUID(), kind: "legacy-html", html: record.html }]
    }

    if (record.kind === "block" && typeof record.blockId === "string" && record.values && typeof record.values === "object" && !Array.isArray(record.values)) {
      const values = Object.fromEntries(
        Object.entries(record.values as Record<string, unknown>).map(([key, item]) => [key, typeof item === "string" ? item : String(item ?? "")])
      )
      const areaCount = record.blockId === GRID_SECTION_BLOCK_ID ? parseAreaCount(values.areaCount) : null
      const rawChildren =
        record.children && typeof record.children === "object" && !Array.isArray(record.children)
          ? Object.fromEntries(
              Object.entries(record.children as Record<string, unknown>).map(([slotKey, slotValue]) => [
                slotKey,
                sanitizeNestedPageBuilderItems(slotValue),
              ])
            )
          : undefined

      return [
        {
          instanceId: crypto.randomUUID(),
          kind: "block",
          blockId: record.blockId,
          values,
          children: areaCount ? normalizeGridChildren(rawChildren, areaCount) : rawChildren,
        } satisfies PageBuilderBlockItem,
      ]
    }

    return []
  })
}

type SerializablePageBuilderItem =
  | { kind: "legacy-html"; html: string }
  | {
      kind: "block"
      blockId: string
      values: BlockValues
      children?: Record<string, SerializablePageBuilderItem[]>
    }

function toSerializablePageBuilderItems(items: PageBuilderItem[]): SerializablePageBuilderItem[] {
  return items.map((item) => {
    if (item.kind === "legacy-html") {
      return { kind: "legacy-html", html: item.html }
    }

    return {
      kind: "block",
      blockId: item.blockId,
      values: item.values,
      children: item.children
        ? Object.fromEntries(Object.entries(item.children).map(([slotKey, slotItems]) => [slotKey, toSerializablePageBuilderItems(slotItems)]))
        : undefined,
    }
  })
}

export function encodeNestedPageBuilderItems(items: PageBuilderItem[]) {
  return encodeURIComponent(JSON.stringify(toSerializablePageBuilderItems(items)))
}

export function decodeNestedPageBuilderItems(value: string | null | undefined) {
  if (!value) return []
  const parsed = decodeValues(value)
  return sanitizeNestedPageBuilderItems(parsed)
}

function renderPlaceholderTag(name: string, attributes: Array<[string, string]>) {
  const serialized = attributes
    .filter(([, value]) => value.trim())
    .map(([key, value]) => `${key}="${escapeHtml(value)}"`)
    .join(" ")

  return `
    <div style="border:1px solid #e5d6c7;background:#f7f1ea;padding:16px 18px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:13px;line-height:1.7;color:#5a4f47;white-space:pre-wrap;">
      &lt;${name}${serialized ? ` ${serialized}` : ""} /&gt;
    </div>
  `
}

function buildImageItems(mediaImages: MediaImageOption[]) {
  return [
    { text: "No image", value: "" },
    ...mediaImages.map((image) => ({
      text: image.name || image.id,
      value: image.url,
    })),
  ]
}

export function createPageBuilderItem(definition: PageBuilderDefinition): PageBuilderItem {
  const values = { ...definition.initialData }
  return {
    instanceId: crypto.randomUUID(),
    kind: "block",
    blockId: definition.id,
    values,
    children: definition.id === GRID_SECTION_BLOCK_ID ? createGridChildren(parseAreaCount(values.areaCount)) : undefined,
  }
}

export function getPageBuilderDefinitions(
  mediaImages: MediaImageOption[],
  collections: CollectionOption[]
): PageBuilderDefinition[] {
  const imageItems = buildImageItems(mediaImages)
  const collectionItems = collections.map((collection) => ({ text: collection.title, value: collection.slug }))
  const collectionFilterItems = [{ text: "All collections", value: "" }, ...collectionItems]

  const definitions: PageBuilderDefinition[] = [
    {
      id: GRID_SECTION_BLOCK_ID,
      label: "Grid Section",
      title: "Grid Section",
      fields: [
        {
          type: "selectbox",
          name: "direction",
          label: "Grid direction",
          items: [
            { text: "Rows", value: "rows" },
            { text: "Columns", value: "columns" },
          ],
        },
        {
          type: "selectbox",
          name: "areaCount",
          label: "Areas",
          items: [
            { text: "2 areas", value: "2" },
            { text: "3 areas", value: "3" },
            { text: "4 areas", value: "4" },
            { text: "5 areas", value: "5" },
            { text: "6 areas", value: "6" },
          ],
        },
      ],
      initialData: {
        direction: "columns",
        areaCount: "2",
      },
      placeholder: (values) =>
        renderPlaceholderTag("GridSection", [
          ["direction", values.direction || "columns"],
          ["areas", values.areaCount || "2"],
        ]),
    },
    {
      id: "home-hero",
      label: "Home Hero",
      title: "Home Hero",
      fields: [
        { type: "imagepicker", name: "backgroundImage", label: "Background image", items: imageItems },
        { type: "input", name: "backgroundAlt", label: "Background alt text" },
        { type: "input", name: "eyebrow", label: "Eyebrow" },
        { type: "input", name: "title", label: "Title" },
        { type: "textarea", name: "description", label: "Description", rows: 3 },
        { type: "input", name: "primaryButtonLabel", label: "Primary button text" },
        { type: "input", name: "primaryButtonUrl", label: "Primary button URL" },
        { type: "input", name: "secondaryButtonLabel", label: "Secondary button text" },
        { type: "input", name: "secondaryButtonUrl", label: "Secondary button URL" },
        { type: "checkbox", name: "showScrollIndicator", label: "Show scroll indicator" },
      ],
      initialData: {
        backgroundImage: mediaImages[0]?.url ?? "/images/collection-wedding.jpg",
        backgroundAlt: "Elegant Afghan and Desi dress with intricate embroidery",
        eyebrow: "Afghan & Desi Fashion",
        title: "Wear Your Culture with Elegance",
        description: "Preserving the beauty of traditional craftsmanship while redefining it for today's generation.",
        primaryButtonLabel: "Explore Collection",
        primaryButtonUrl: "/shop",
        secondaryButtonLabel: "Our Story",
        secondaryButtonUrl: "#about",
        showScrollIndicator: "true",
      },
      placeholder: (values) =>
        renderPlaceholderTag("HeroSection", [
          ["title", values.title || ""],
          ["primaryButton", values.primaryButtonLabel || ""],
          ["primaryUrl", values.primaryButtonUrl || ""],
          ["secondaryButton", values.secondaryButtonLabel || ""],
          ["secondaryUrl", values.secondaryButtonUrl || ""],
        ]),
    },
    {
      id: "editorial-hero",
      label: "Editorial Hero",
      title: "Editorial Hero",
      fields: [
        { type: "imagepicker", name: "image", label: "Image", items: imageItems },
        { type: "selectbox", name: "imagePosition", label: "Image position", items: [{ text: "Left", value: "left" }, { text: "Right", value: "right" }] },
        { type: "input", name: "imageAlt", label: "Image alt text" },
        { type: "input", name: "imageBadgeText", label: "Image badge text" },
        { type: "input", name: "eyebrow", label: "Eyebrow" },
        { type: "input", name: "title", label: "Title" },
        { type: "textarea", name: "description", label: "Description", rows: 3 },
        { type: "input", name: "detailTitle", label: "Detail title" },
        { type: "textarea", name: "detailText", label: "Detail text", rows: 3 },
        { type: "input", name: "primaryButtonLabel", label: "Primary button text" },
        { type: "input", name: "primaryButtonUrl", label: "Primary button URL" },
        { type: "input", name: "secondaryButtonLabel", label: "Secondary button text" },
        { type: "input", name: "secondaryButtonUrl", label: "Secondary button URL" },
      ],
      initialData: {
        image: mediaImages[0]?.url ?? "/images/collection-wedding.jpg",
        imagePosition: "right",
        imageBadgeText: "Modern Hero",
        imageAlt: "Elegant Afghan dress editorial portrait",
        eyebrow: "New Season Story",
        title: "A more editorial way to introduce your page.",
        description: "Pair strong imagery with a more structured content block for launches, campaigns, or a more premium landing moment.",
        detailTitle: "Crafted for standout pages",
        detailText: "Use this hero when you want a stronger art direction than the default centered hero.",
        primaryButtonLabel: "Explore Collection",
        primaryButtonUrl: "/shop",
        secondaryButtonLabel: "Read The Story",
        secondaryButtonUrl: "/about",
      },
      placeholder: (values) =>
        renderPlaceholderTag("EditorialHeroSection", [
          ["title", values.title || ""],
          ["primaryButton", values.primaryButtonLabel || ""],
          ["secondaryButton", values.secondaryButtonLabel || ""],
        ]),
    },
    {
      id: "home-marquee-banner",
      label: "Marquee Banner",
      title: "Marquee Banner",
      fields: [{ type: "textarea", name: "items", label: "Items", rows: 6, placeholder: "One item per line" }],
      initialData: {
        items: "Handcrafted with Love\nTraditional Afghan Embroidery\nFree Worldwide Shipping\nPremium Fabrics\nCelebrating Heritage\nMade with Pride",
      },
      placeholder: (values) => renderPlaceholderTag("MarqueeBanner", [["items", values.items || ""]]),
    },
    {
      id: "home-collections",
      label: "Collections Section",
      title: "Collections Section",
      fields: [
        { type: "input", name: "eyebrow", label: "Eyebrow" },
        { type: "input", name: "title", label: "Title" },
        { type: "textarea", name: "description", label: "Description", rows: 3 },
        { type: "orderlist", name: "collectionOrder", label: "Collections to show", items: collectionItems },
      ],
      initialData: {
        eyebrow: "Our Collections",
        title: "Tradition Meets Contemporary",
        description: "Each collection is a tribute to Afghan artistry, meticulously crafted with attention to every stitch and detail.",
        collectionOrder: collections.map((collection) => collection.slug).join(","),
      },
      placeholder: (values) => renderPlaceholderTag("CollectionsSection", [
        ["eyebrow", values.eyebrow || ""],
        ["title", values.title || ""],
        ["description", values.description || ""],
        ["collectionOrder", values.collectionOrder || ""],
      ]),
    },
    {
      id: "home-about",
      label: "About Section",
      title: "About Section",
      fields: [
        { type: "imagepicker", name: "imageSrc", label: "Image", items: imageItems },
        { type: "selectbox", name: "imagePosition", label: "Image position", items: [{ text: "Left", value: "left" }, { text: "Right", value: "right" }] },
        { type: "input", name: "imageAlt", label: "Image alt text" },
        { type: "input", name: "eyebrow", label: "Eyebrow" },
        { type: "input", name: "title", label: "Title" },
        { type: "textarea", name: "bodyOne", label: "Paragraph one", rows: 3 },
        { type: "textarea", name: "bodyTwo", label: "Paragraph two", rows: 3 },
        { type: "input", name: "valueOneTitle", label: "Value one title" },
        { type: "textarea", name: "valueOneDescription", label: "Value one description", rows: 2 },
        { type: "input", name: "valueTwoTitle", label: "Value two title" },
        { type: "textarea", name: "valueTwoDescription", label: "Value two description", rows: 2 },
        { type: "input", name: "valueThreeTitle", label: "Value three title" },
        { type: "textarea", name: "valueThreeDescription", label: "Value three description", rows: 2 },
        { type: "input", name: "buttonLabel", label: "Button text" },
        { type: "input", name: "buttonUrl", label: "Button URL" },
      ],
      initialData: {
        imageSrc: mediaImages[0]?.url ?? "/images/about-craft.jpg",
        imagePosition: "left",
        imageAlt: "Traditional Afghan embroidery craftsmanship",
        eyebrow: "Our Story",
        title: "Where Tradition Finds Its Future",
        bodyOne: "This store is built to celebrate craftsmanship, identity, and thoughtful design through pieces that feel timeless and personal.",
        bodyTwo: "Blending tradition with contemporary style, our pieces let you wear your culture with elegance, wherever you are in the world.",
        valueOneTitle: "Heritage",
        valueOneDescription: "Every stitch carries generations of Afghan artistry and tradition.",
        valueTwoTitle: "Craftsmanship",
        valueTwoDescription: "Handcrafted with precision, using techniques passed down through centuries.",
        valueThreeTitle: "Identity",
        valueThreeDescription: "Designs that celebrate who you are and where you come from.",
        buttonLabel: "Learn More",
        buttonUrl: "/about",
      },
      placeholder: (values) =>
        renderPlaceholderTag("AboutSection", [
          ["title", values.title || ""],
          ["buttonLabel", values.buttonLabel || ""],
          ["buttonUrl", values.buttonUrl || ""],
        ]),
    },
    {
      id: "home-wedding-cta",
      label: "Image & Text CTA",
      title: "Image & Text CTA",
      fields: [
        { type: "imagepicker", name: "imageSrc", label: "Image", items: imageItems },
        { type: "selectbox", name: "imagePosition", label: "Image position", items: [{ text: "Left", value: "left" }, { text: "Right", value: "right" }] },
        { type: "input", name: "imageAlt", label: "Image alt text" },
        { type: "input", name: "eyebrow", label: "Eyebrow" },
        { type: "input", name: "title", label: "Title" },
        { type: "textarea", name: "description", label: "Description", rows: 4 },
        { type: "input", name: "primaryButtonLabel", label: "Primary button text" },
        { type: "input", name: "primaryButtonUrl", label: "Primary button URL" },
        { type: "input", name: "secondaryButtonLabel", label: "Secondary button text" },
        { type: "input", name: "secondaryButtonUrl", label: "Secondary button URL" },
      ],
      initialData: {
        imageSrc: mediaImages[0]?.url ?? "/images/collection-wedding.jpg",
        imagePosition: "right",
        imageAlt: "Featured collection",
        eyebrow: "Discover More",
        title: "Explore What We Have to Offer",
        description:
          "Highlight a collection, service, or story with supporting text and clear actions for your visitors.",
        primaryButtonLabel: "Learn More",
        primaryButtonUrl: "/about",
        secondaryButtonLabel: "View Collection",
        secondaryButtonUrl: "/shop",
      },
      placeholder: (values) =>
        renderPlaceholderTag("WeddingCta", [
          ["title", values.title || ""],
          ["primaryButton", values.primaryButtonLabel || ""],
          ["secondaryButton", values.secondaryButtonLabel || ""],
        ]),
    },
    {
      id: "home-testimonials",
      label: "Testimonials",
      title: "Testimonials",
      fields: [
        { type: "input", name: "eyebrow", label: "Eyebrow" },
        { type: "input", name: "title", label: "Title" },
        { type: "checkbox", name: "showGoogleBadge", label: "Show Google review badge" },
        { type: "input", name: "googleRating", label: "Google rating" },
        { type: "input", name: "googleReviewCount", label: "Total Google reviews" },
        { type: "input", name: "googleBusinessUrl", label: "Google Business Profile URL" },
        { type: "input", name: "testimonialOneName", label: "Testimonial one name" },
        { type: "input", name: "testimonialOneLocation", label: "Testimonial one location" },
        { type: "textarea", name: "testimonialOneText", label: "Testimonial one text", rows: 3 },
        { type: "input", name: "testimonialTwoName", label: "Testimonial two name" },
        { type: "input", name: "testimonialTwoLocation", label: "Testimonial two location" },
        { type: "textarea", name: "testimonialTwoText", label: "Testimonial two text", rows: 3 },
        { type: "input", name: "testimonialThreeName", label: "Testimonial three name" },
        { type: "input", name: "testimonialThreeLocation", label: "Testimonial three location" },
        { type: "textarea", name: "testimonialThreeText", label: "Testimonial three text", rows: 3 },
      ],
      initialData: {
        eyebrow: "Testimonials",
        title: "Worn with Pride",
        showGoogleBadge: "false",
        googleRating: "4.9",
        googleReviewCount: "100",
        googleBusinessUrl: "",
        testimonialOneName: "Farida Ahmadi",
        testimonialOneLocation: "The Hague, Netherlands",
        testimonialOneText:
          "The craftsmanship is absolutely breathtaking. I wore the dress to a wedding and received countless compliments. It made me feel deeply connected to my roots.",
        testimonialTwoName: "Ahmad Karimi",
        testimonialTwoLocation: "Antwerp, Belgium",
        testimonialTwoText:
          "Finally, a brand that understands how to blend our traditions with modern style. The shalwar kameez fits perfectly and the quality is outstanding.",
        testimonialThreeName: "Mariam Noori",
        testimonialThreeLocation: "Amsterdam, Netherlands",
        testimonialThreeText:
          "My bridal outfit was the highlight of my wedding. The intricate embroidery and attention to detail exceeded every expectation.",
      },
      placeholder: (values) =>
        renderPlaceholderTag("TestimonialsSection", [
          ["title", values.title || ""],
          ["count", "3"],
        ]),
    },
    {
      id: "home-newsletter",
      label: "Newsletter",
      title: "Newsletter",
      fields: [
        { type: "input", name: "eyebrow", label: "Eyebrow" },
        { type: "input", name: "title", label: "Title" },
        { type: "textarea", name: "description", label: "Description", rows: 3 },
        { type: "input", name: "buttonLabel", label: "Button text" },
        { type: "input", name: "disclaimer", label: "Disclaimer" },
      ],
      initialData: {
        eyebrow: "Stay Connected",
        title: "",
        description: "Be the first to discover new collections, exclusive offers, and stories of our heritage.",
        buttonLabel: "Subscribe",
        disclaimer: "No spam, ever. Unsubscribe anytime.",
      },
      placeholder: (values) =>
        renderPlaceholderTag("NewsletterSection", [
          ["title", values.title || "Join the shop list"],
          ["buttonLabel", values.buttonLabel || ""],
        ]),
    },
    {
      id: "contact-section",
      label: "Contact Section",
      title: "Contact Section",
      fields: [
        { type: "input", name: "eyebrow", label: "Eyebrow" },
        { type: "input", name: "title", label: "Title" },
        { type: "textarea", name: "description", label: "Description", rows: 3 },
        { type: "input", name: "detailsEyebrow", label: "Details eyebrow" },
        { type: "input", name: "detailsTitle", label: "Details title" },
        { type: "textarea", name: "detailsDescription", label: "Details description", rows: 3 },
        { type: "input", name: "contactEmail", label: "Contact email" },
        { type: "input", name: "contactPhone", label: "Contact phone" },
        { type: "textarea", name: "contactAddress", label: "Contact address", rows: 2 },
        { type: "textarea", name: "contactHours", label: "Opening hours", rows: 2 },
        { type: "input", name: "formEyebrow", label: "Form eyebrow" },
        { type: "input", name: "formTitle", label: "Form title" },
        { type: "input", name: "submitLabel", label: "Submit button text" },
      ],
      initialData: {
        eyebrow: "Get In Touch",
        title: "Contact Your Store",
        description: "Questions about orders, sizing, delivery, or custom requests. Send a message and we will come back to you with the right answer.",
        detailsEyebrow: "Contact Details",
        detailsTitle: "We are available for product questions and order support.",
        detailsDescription: "Use the form for general enquiries. If you already placed an order, include the order number in your subject or message.",
        contactEmail: "hello@yourstore.com",
        contactPhone: "+31 6 12345678",
        contactAddress: "Your showroom address\nCity, Country",
        contactHours: "Mon - Fri: 09:00 - 17:00",
        formEyebrow: "Send a Message",
        formTitle: "Tell us what you need.",
        submitLabel: "Send Message",
      },
      placeholder: (values) =>
        renderPlaceholderTag("ContactSection", [
          ["title", values.title || ""],
          ["submitLabel", values.submitLabel || ""],
        ]),
    },
    {
      id: "text-section",
      label: "Rich Text",
      title: "Rich Text",
      fields: [
        {
          type: "selectbox",
          name: "width",
          label: "Content width",
          items: [
            { text: "Narrow", value: "narrow" },
            { text: "Standard", value: "standard" },
            { text: "Wide", value: "wide" },
            { text: "Full", value: "full" },
          ],
        },
        { type: "richtext", name: "content", label: "Content" },
      ],
      initialData: {
        content:
          "<h2>Section heading</h2><p>Add your first paragraph here.</p><p>Add another paragraph here.</p>",
        width: "standard",
      },
      placeholder: (values) =>
        renderPlaceholderTag("RichTextSection", [["width", values.width || "standard"]]),
    },
    {
      id: "text-component",
      label: "Text Component",
      title: "Text Component",
      fields: [
        { type: "richtext", name: "content", label: "Content" },
      ],
      initialData: {
        content: "<h3>Component heading</h3><p>Add text inside your grid or layout here.</p>",
      },
      placeholder: () => renderPlaceholderTag("TextComponent", []),
    },
    {
      id: "image-component",
      label: "Image Component",
      title: "Image Component",
      fields: [
        { type: "imagepicker", name: "imageUrl", label: "Image", items: imageItems },
        { type: "input", name: "alt", label: "Alt text" },
        {
          type: "selectbox",
          name: "radius",
          label: "Border radius",
          items: [
            { text: "None", value: "none" },
            { text: "Small", value: "sm" },
            { text: "Medium", value: "md" },
            { text: "Large", value: "lg" },
            { text: "XL", value: "xl" },
            { text: "2XL", value: "2xl" },
            { text: "Full", value: "full" },
          ],
        },
        {
          type: "selectbox",
          name: "objectFit",
          label: "Object fit",
          items: [
            { text: "Cover", value: "cover" },
            { text: "Contain", value: "contain" },
            { text: "Fill", value: "fill" },
            { text: "None", value: "none" },
            { text: "Scale down", value: "scale-down" },
          ],
        },
        {
          type: "selectbox",
          name: "objectPosition",
          label: "Object position",
          items: [
            { text: "Center", value: "center" },
            { text: "Top", value: "top" },
            { text: "Bottom", value: "bottom" },
            { text: "Left", value: "left" },
            { text: "Right", value: "right" },
          ],
        },
        { type: "input", name: "width", label: "Width", placeholder: "100%, 320px, 40rem" },
        { type: "input", name: "height", label: "Height", placeholder: "360px, 24rem, auto" },
      ],
      initialData: {
        imageUrl: mediaImages[0]?.url ?? "",
        alt: mediaImages[0]?.name || "Page image",
        radius: "2xl",
        objectFit: "cover",
        objectPosition: "center",
        width: "100%",
        height: "360px",
      },
      placeholder: (values) =>
        renderPlaceholderTag("ImageComponent", [
          ["image", values.imageUrl || ""],
          ["fit", values.objectFit || "cover"],
          ["position", values.objectPosition || "center"],
          ["width", values.width || "100%"],
          ["height", values.height || "360px"],
        ]),
    },
    {
      id: "google-map-component",
      label: "Google Map",
      title: "Google Map",
      fields: [
        {
          type: "textarea",
          name: "embed",
          label: "Google Maps embed URL or iframe",
          placeholder: "Paste the iframe code from Google Maps > Share > Embed a map",
          rows: 4,
        },
        { type: "input", name: "title", label: "Accessible map title", placeholder: "Store location" },
        { type: "input", name: "height", label: "Height", placeholder: "420px" },
        {
          type: "selectbox",
          name: "width",
          label: "Width",
          items: [
            { text: "Contained", value: "contained" },
            { text: "Full width", value: "full" },
          ],
        },
        {
          type: "selectbox",
          name: "spaceBelow",
          label: "Space below",
          items: [
            { text: "None", value: "none" },
            { text: "Small", value: "small" },
            { text: "Medium", value: "medium" },
            { text: "Large", value: "large" },
            { text: "Extra large", value: "extra-large" },
          ],
        },
      ],
      initialData: {
        embed: "",
        title: "Store location",
        height: "420px",
        width: "contained",
        spaceBelow: "large",
      },
      placeholder: (values) =>
        renderPlaceholderTag("GoogleMap", [
          ["title", values.title || "Store location"],
          ["height", values.height || "420px"],
          ["width", values.width || "contained"],
          ["spaceBelow", values.spaceBelow || "large"],
        ]),
    },
    {
      id: "shop-with-filters",
      label: "Shop with Filters",
      title: "Shop with Filters",
      fields: [],
      initialData: {},
      placeholder: () => renderPlaceholderTag("ShopWithFilters", []),
    },
    {
      id: "featured-showcase-grid",
      label: "Featured Products Grid",
      title: "Featured Products Grid",
      fields: [
        { type: "input", name: "eyebrow", label: "Eyebrow" },
        { type: "input", name: "title", label: "Section title" },
        { type: "input", name: "buttonLabel", label: "Button label" },
        { type: "input", name: "buttonUrl", label: "Button URL" },
        { type: "selectbox", name: "collectionSlug", label: "Collection", items: collectionFilterItems },
        { type: "checkbox", name: "showFeatured", label: "Featured" },
        { type: "checkbox", name: "showNew", label: "New" },
        { type: "checkbox", name: "showBestseller", label: "Bestseller" },
        {
          type: "selectbox",
          name: "productCount",
          label: "Products to show",
          items: [
            { text: "2 products", value: "2" },
            { text: "3 products", value: "3" },
            { text: "4 products", value: "4" },
          ],
        },
      ],
      initialData: {
        eyebrow: "Featured",
        title: "New Arrivals",
        buttonLabel: "View All Products",
        buttonUrl: "/shop",
        collectionSlug: "",
        showFeatured: "true",
        showNew: "false",
        showBestseller: "false",
        productCount: "4",
      },
      placeholder: (values) =>
        renderPlaceholderTag("FeaturedProducts", [
          ["collection", values.collectionSlug || ""],
          ["count", values.productCount || "4"],
          ["title", values.title || ""],
        ]),
    },
  ]

  return definitions.map((definition) => ({
    ...definition,
    fields: [
      { type: "color", name: "backgroundColor", label: "Background color" },
      ...definition.fields,
    ],
    initialData: {
      backgroundColor: "",
      ...definition.initialData,
    },
  }))
}

export function buildPageBuilderItemsFromContent(content: string): PageBuilderItem[] {
  const chunks = parsePageContent(content)

  return chunks.reduce<PageBuilderItem[]>((items, chunk) => {
    if (chunk.type === "html") {
      if (!chunk.html.trim()) return items
      items.push({ instanceId: crypto.randomUUID(), kind: "legacy-html", html: chunk.html })
      return items
    }

    items.push({
      instanceId: crypto.randomUUID(),
      kind: "block",
      blockId: chunk.id,
      values: chunk.values,
      children:
        chunk.id === GRID_SECTION_BLOCK_ID
          ? normalizeGridChildren(
              (() => {
                const parsed = decodeValues(chunk.values.childrenBySlot || "")
                if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return undefined
                return Object.fromEntries(
                  Object.entries(parsed as Record<string, unknown>).map(([slotKey, slotValue]) => [
                    slotKey,
                    sanitizeNestedPageBuilderItems(slotValue),
                  ])
                )
              })(),
              parseAreaCount(chunk.values.areaCount)
            )
          : undefined,
    })
    return items
  }, [])
}

export function serializePageBuilderItems(
  items: PageBuilderItem[],
  definitionsById: Map<string, PageBuilderDefinition>
): string {
  return items
    .map((item) => {
      if (item.kind === "legacy-html") return item.html

      const definition = definitionsById.get(item.blockId)
      if (!definition) return ""
      const values =
        item.blockId === GRID_SECTION_BLOCK_ID
          ? {
              ...item.values,
              children: encodeNestedPageBuilderItems(
                Object.entries(normalizeGridChildren(item.children, parseAreaCount(item.values.areaCount))).flatMap(([, slotItems]) => slotItems)
              ),
              childrenBySlot: encodeURIComponent(
                JSON.stringify(
                  Object.fromEntries(
                    Object.entries(normalizeGridChildren(item.children, parseAreaCount(item.values.areaCount))).map(([slotKey, slotItems]) => [
                      slotKey,
                      toSerializablePageBuilderItems(slotItems),
                    ])
                  )
                )
              ),
            }
          : item.values

      return `
        <section
          data-page-block="${escapeHtml(definition.id)}"
          data-page-block-values="${escapeHtml(encodeValues(values))}"
          style="margin:24px 0;"
        >
          ${definition.placeholder(item.values)}
        </section>
      `
    })
    .join("")
}
