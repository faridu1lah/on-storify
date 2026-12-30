import { decodePageBlockValues } from "@/lib/page-block-parser"

type MediaImageOption = {
  id: string
  url: string
  name: string
}

type CollectionOption = {
  slug: string
  title: string
}

type BlockValues = Record<string, string>

type TinyField =
  | { type: "input"; name: string; label: string }
  | { type: "textarea"; name: string; label: string }
  | { type: "selectbox"; name: string; label: string; items: Array<{ text: string; value: string }> }

type BlockDefinition = {
  id: string
  label: string
  title: string
  fields: TinyField[]
  initialData: BlockValues
  placeholder: (values: BlockValues) => string
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;")
}

function escapeAttribute(value: string) {
  return escapeHtml(value)
}

function encodeValues(values: BlockValues) {
  return encodeURIComponent(JSON.stringify(values))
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

function renderBlockWrapper(definition: BlockDefinition, values: BlockValues) {
  return `
    <section
      data-page-block="${escapeAttribute(definition.id)}"
      data-page-block-values="${escapeAttribute(encodeValues(values))}"
      style="margin:24px 0;"
    >
      ${definition.placeholder(values)}
    </section>
  `
}

function getBlockDefinitions(mediaImages: MediaImageOption[], collections: CollectionOption[]): BlockDefinition[] {
  const imageItems = buildImageItems(mediaImages)
  const collectionItems = collections.map((collection) => ({
    text: collection.title,
    value: collection.slug,
  }))

  return [
    {
      id: "text-section",
      label: "Text Section",
      title: "Text Section",
      fields: [
        { type: "input", name: "eyebrow", label: "Eyebrow" },
        { type: "input", name: "title", label: "Heading" },
        { type: "textarea", name: "body", label: "Paragraphs" },
        {
          type: "selectbox",
          name: "align",
          label: "Alignment",
          items: [
            { text: "Left", value: "left" },
            { text: "Center", value: "center" },
            { text: "Right", value: "right" },
          ],
        },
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
      ],
      initialData: {
        eyebrow: "Story",
        title: "Section heading",
        body: "Add your first paragraph here.\n\nAdd another paragraph here.",
        align: "left",
        width: "standard",
      },
      placeholder: (values) =>
        renderPlaceholderTag("TextSection", [
          ["eyebrow", values.eyebrow || ""],
          ["title", values.title || ""],
          ["align", values.align || "left"],
          ["width", values.width || "standard"],
        ]),
    },
    {
      id: "image-section",
      label: "Image Section",
      title: "Image Section",
      fields: [
        { type: "selectbox", name: "imageUrl", label: "Image", items: imageItems },
        { type: "input", name: "alt", label: "Alt text" },
        { type: "input", name: "caption", label: "Caption" },
        {
          type: "selectbox",
          name: "align",
          label: "Alignment",
          items: [
            { text: "Center", value: "center" },
            { text: "Left", value: "left" },
            { text: "Right", value: "right" },
          ],
        },
        {
          type: "selectbox",
          name: "width",
          label: "Image width",
          items: [
            { text: "Narrow", value: "narrow" },
            { text: "Standard", value: "standard" },
            { text: "Full", value: "full" },
          ],
        },
      ],
      initialData: {
        imageUrl: mediaImages[0]?.url ?? "",
        alt: mediaImages[0]?.name || "Page image",
        caption: "",
        align: "center",
        width: "standard",
      },
      placeholder: (values) =>
        renderPlaceholderTag("ImageSection", [
          ["src", values.imageUrl || ""],
          ["alt", values.alt || ""],
          ["caption", values.caption || ""],
          ["align", values.align || "center"],
          ["width", values.width || "standard"],
        ]),
    },
    {
      id: "button-section",
      label: "Button CTA",
      title: "Button CTA",
      fields: [
        { type: "input", name: "label", label: "Button label" },
        { type: "input", name: "url", label: "Button URL" },
        {
          type: "selectbox",
          name: "variant",
          label: "Style",
          items: [
            { text: "Primary", value: "default" },
            { text: "Outline", value: "outline" },
            { text: "Secondary", value: "secondary" },
            { text: "Ghost", value: "ghost" },
          ],
        },
        {
          type: "selectbox",
          name: "align",
          label: "Alignment",
          items: [
            { text: "Center", value: "center" },
            { text: "Left", value: "left" },
            { text: "Right", value: "right" },
          ],
        },
      ],
      initialData: {
        label: "Shop Now",
        url: "/shop",
        variant: "default",
        align: "center",
      },
      placeholder: (values) =>
        renderPlaceholderTag("ButtonSection", [
          ["label", values.label || ""],
          ["url", values.url || ""],
          ["variant", values.variant || "default"],
          ["align", values.align || "center"],
        ]),
    },
    {
      id: "home-hero",
      label: "Home Hero",
      title: "Home Hero",
      fields: [
        { type: "selectbox", name: "backgroundImage", label: "Background image", items: imageItems },
        { type: "input", name: "backgroundAlt", label: "Background alt text" },
        { type: "input", name: "eyebrow", label: "Eyebrow" },
        { type: "input", name: "title", label: "Title" },
        { type: "textarea", name: "description", label: "Description" },
        { type: "input", name: "primaryButtonLabel", label: "Primary button text" },
        { type: "input", name: "primaryButtonUrl", label: "Primary button URL" },
        { type: "input", name: "secondaryButtonLabel", label: "Secondary button text" },
        { type: "input", name: "secondaryButtonUrl", label: "Secondary button URL" },
        {
          type: "selectbox",
          name: "showScrollIndicator",
          label: "Show scroll indicator",
          items: [
            { text: "Yes", value: "true" },
            { text: "No", value: "false" },
          ],
        },
      ],
      initialData: {
        backgroundImage: mediaImages[0]?.url ?? "/images/collection-wedding.jpg",
        backgroundAlt: "Elegant Afghan and Desi dress with intricate embroidery",
        eyebrow: "Afghan & Desi Fashion",
        title: "Wear Your Culture with Elegance",
        description: "Preserving the beauty of traditional craftsmanship while redefining it for today&apos;s generation.",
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
      id: "home-marquee-banner",
      label: "Home Marquee Banner",
      title: "Home Marquee Banner",
      fields: [],
      initialData: {},
      placeholder: () => renderPlaceholderTag("MarqueeBanner", []),
    },
    {
      id: "home-collections",
      label: "Home Collections",
      title: "Home Collections",
      fields: [],
      initialData: {},
      placeholder: () => renderPlaceholderTag("CollectionsSection", []),
    },
    {
      id: "home-about",
      label: "Home About Section",
      title: "Home About Section",
      fields: [],
      initialData: {},
      placeholder: () => renderPlaceholderTag("AboutSection", []),
    },
    {
      id: "home-wedding-cta",
      label: "Home Wedding CTA",
      title: "Home Wedding CTA",
      fields: [],
      initialData: {},
      placeholder: () => renderPlaceholderTag("WeddingCta", []),
    },
    {
      id: "home-testimonials",
      label: "Home Testimonials",
      title: "Home Testimonials",
      fields: [],
      initialData: {},
      placeholder: () => renderPlaceholderTag("TestimonialsSection", []),
    },
    {
      id: "home-newsletter",
      label: "Home Newsletter",
      title: "Home Newsletter",
      fields: [],
      initialData: {},
      placeholder: () => renderPlaceholderTag("NewsletterSection", []),
    },
    {
      id: "featured-showcase-grid",
      label: "Featured Products",
      title: "Featured Products",
      fields: [
        { type: "input", name: "eyebrow", label: "Eyebrow" },
        { type: "input", name: "title", label: "Section title" },
        { type: "input", name: "buttonLabel", label: "Button label" },
        { type: "input", name: "buttonUrl", label: "Button URL" },
        { type: "selectbox", name: "collectionSlug", label: "Collection", items: collectionItems },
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
        collectionSlug: collections[0]?.slug ?? "",
        productCount: "4",
      },
      placeholder: (values) =>
        renderPlaceholderTag("FeaturedProducts", [
          ["collection", values.collectionSlug || ""],
          ["count", values.productCount || "4"],
          ["title", values.title || ""],
          ["eyebrow", values.eyebrow || ""],
          ["buttonLabel", values.buttonLabel || ""],
          ["buttonUrl", values.buttonUrl || ""],
        ]),
    },
  ]
}

function findSelectedBlock(editor: any) {
  const node = editor.selection.getNode()
  return editor.dom.getParent(node, "[data-page-block]") as HTMLElement | null
}

function openBlockDialog(
  editor: any,
  definition: BlockDefinition,
  mode: "insert" | "edit",
  values: BlockValues,
  selectedBlock?: HTMLElement | null
) {
  editor.windowManager.open({
    title: mode === "edit" ? `Edit ${definition.label}` : `Insert ${definition.label}`,
    body: {
      type: "panel",
      items: definition.fields,
    },
    initialData: values,
    buttons: [
      { type: "cancel", text: "Cancel" },
      { type: "submit", text: mode === "edit" ? "Update" : "Insert", primary: true },
    ],
    onSubmit(api: any) {
      const nextValues = api.getData() as BlockValues
      const markup = renderBlockWrapper(definition, nextValues)
      if (mode === "edit" && selectedBlock) {
        editor.dom.setOuterHTML(selectedBlock, markup)
      } else {
        editor.insertContent(markup)
      }
      api.close()
    },
  })
}

export function createPageEditorSetup(mediaImages: MediaImageOption[], collections: CollectionOption[]) {
  const blockDefinitions = getBlockDefinitions(mediaImages, collections)
  const definitionsById = new Map(blockDefinitions.map((definition) => [definition.id, definition]))

  return (editor: any) => {
    editor.ui.registry.addMenuButton("sectionblocks", {
      text: "Sections",
      fetch(callback: (items: any[]) => void) {
        callback(
          blockDefinitions.map((definition) => ({
            type: "menuitem",
            text: definition.label,
            onAction: () => openBlockDialog(editor, definition, "insert", definition.initialData),
          }))
        )
      },
    })

    editor.ui.registry.addButton("editsectionblock", {
      text: "Edit Section",
      tooltip: "Edit selected section block",
      onAction: () => {
        const selectedBlock = findSelectedBlock(editor)
        if (!selectedBlock) return

        const blockId = selectedBlock.getAttribute("data-page-block")
        const definition = blockId ? definitionsById.get(blockId) : null
        if (!definition) return

        const savedValues = decodePageBlockValues(selectedBlock.getAttribute("data-page-block-values")) ?? definition.initialData
        openBlockDialog(editor, definition, "edit", savedValues, selectedBlock)
      },
      onSetup(api: any) {
        const updateState = () => api.setEnabled(Boolean(findSelectedBlock(editor)))
        editor.on("NodeChange", updateState)
        updateState()
        return () => editor.off("NodeChange", updateState)
      },
    })

    editor.ui.registry.addContextToolbar("sectionblocktoolbar", {
      predicate: (node: HTMLElement) => Boolean(editor.dom.getParent(node, "[data-page-block]")),
      items: "editsectionblock",
      position: "node",
      scope: "node",
    })
  }
}
