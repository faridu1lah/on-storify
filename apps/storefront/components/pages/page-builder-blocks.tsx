import ShopImage from "next/image"
import { cloneElement, isValidElement, type CSSProperties, type ReactElement, type ReactNode } from "react"
import Link from "next/link"
import { buttonVariants } from "@/components/ui/button"
import { sanitizeHtml } from "@/lib/sanitize-html"
import { cn } from "@/lib/utils"

type BlockValues = Record<string, string>

export function PageBlockBackground({ color, children }: { color?: string; children: ReactNode }) {
  if (!isValidElement(children) || !color) return children
  const child = children as ReactElement<{ style?: CSSProperties }>
  return cloneElement(child, { style: { ...child.props.style, backgroundColor: color } })
}

function getImageRadiusClass(radius: string) {
  if (radius === "none") return "rounded-none"
  if (radius === "sm") return "rounded-sm"
  if (radius === "md") return "rounded-md"
  if (radius === "lg") return "rounded-lg"
  if (radius === "xl") return "rounded-xl"
  if (radius === "full") return "rounded-[999px]"
  return "rounded-2xl"
}

function getImageFitClass(objectFit: string) {
  if (objectFit === "contain") return "object-contain"
  if (objectFit === "fill") return "object-fill"
  if (objectFit === "none") return "object-none"
  if (objectFit === "scale-down") return "object-scale-down"
  return "object-cover"
}

function getImagePositionClass(position: string) {
  if (position === "top") return "object-top"
  if (position === "bottom") return "object-bottom"
  if (position === "left") return "object-left"
  if (position === "right") return "object-right"
  return "object-center"
}

function getGridClasses(direction: string, areaCount: number) {
  const count = Math.max(2, Math.min(6, areaCount))

  if (direction === "rows") {
    if (count === 2) return "grid-cols-1 md:grid-flow-col md:grid-rows-2"
    if (count === 3) return "grid-cols-1 md:grid-flow-col md:grid-rows-3"
    if (count === 4) return "grid-cols-1 md:grid-flow-col md:grid-rows-4"
    if (count === 5) return "grid-cols-1 md:grid-flow-col md:grid-rows-5"
    return "grid-cols-1 md:grid-flow-col md:grid-rows-6"
  }

  if (count === 2) return "grid-cols-1 md:grid-cols-2"
  if (count === 3) return "grid-cols-1 md:grid-cols-3"
  if (count === 4) return "grid-cols-1 md:grid-cols-2 xl:grid-cols-4"
  if (count === 5) return "grid-cols-1 md:grid-cols-2 xl:grid-cols-5"
  return "grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6"
}

function splitParagraphs(value: string) {
  return value
    .split(/\n\s*\n/g)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
}

export function PageTextSection({ values, style }: { values: BlockValues; style?: CSSProperties }) {
  const width =
    values.width === "full"
      ? "max-w-none"
      : values.width === "wide"
        ? "max-w-7xl"
        : values.width === "narrow"
          ? "max-w-3xl"
          : "max-w-4xl"
  const paragraphs = splitParagraphs(values.body || "")
  const richContent = values.content?.trim()

  if (richContent) {
    const safeRichContent = sanitizeHtml(richContent)

    return (
      <section className="px-6 py-12 lg:px-8" style={style}>
        <div
          className={cn("page-richtext mx-auto", width)}
          dangerouslySetInnerHTML={{ __html: safeRichContent }}
        />
      </section>
    )
  }

  return (
    <section className="px-6 py-12 lg:px-8" style={style}>
      <div
        className={cn("mx-auto", width)}
      >
        {values.eyebrow ? (
          <p className="mb-3 text-xs font-semibold uppercase tracking-[0.24em] text-primary">{values.eyebrow}</p>
        ) : null}
        {values.title ? <h2 className="font-serif text-3xl font-bold tracking-tight md:text-5xl">{values.title}</h2> : null}
        {paragraphs.length ? (
          <div className="mt-5 space-y-4 text-base leading-8 text-muted-foreground md:text-lg">
            {paragraphs.map((paragraph, index) => (
              <p key={index}>{paragraph}</p>
            ))}
          </div>
        ) : null}
      </div>
    </section>
  )
}

export function PageTextComponent({ values, style }: { values: BlockValues; style?: CSSProperties }) {
  const richContent = values.content?.trim()

  if (!richContent) return null

  const safeRichContent = sanitizeHtml(richContent)

  return <div className="page-richtext min-w-0" style={style} dangerouslySetInnerHTML={{ __html: safeRichContent }} />
}

export function PageImageComponent({ values, style }: { values: BlockValues; style?: CSSProperties }) {
  if (!values.imageUrl) return null

  return (
    <div
      className="min-w-0"
      style={{
        ...style,
        width: values.width?.trim() || "100%",
      }}
    >
      <ShopImage unoptimized={!values.imageUrl.startsWith("/api/uploads/") && !values.imageUrl.startsWith("/images/")} width={1200} height={800} sizes="100vw"
        src={values.imageUrl}
        alt={values.alt?.trim() || "Page image"}
        className={cn(
          "w-full border border-border shadow-sm",
          getImageRadiusClass(values.radius || "2xl"),
          getImageFitClass(values.objectFit || "cover"),
          getImagePositionClass(values.objectPosition || "center")
        )}
        style={{
          height: values.height?.trim() || "360px",
        }}
      />
    </div>
  )
}

function getGoogleMapsEmbedUrl(value: string) {
  const iframeSource = value.match(/src=["']([^"']+)["']/i)?.[1]
  const candidate = (iframeSource || value).replaceAll("&amp;", "&").trim()

  try {
    const url = new URL(candidate)
    const isGoogleHost = url.hostname === "google.com" || url.hostname.endsWith(".google.com")
    if (url.protocol !== "https:" || !isGoogleHost || !url.pathname.includes("/maps/embed")) return ""
    return url.toString()
  } catch {
    return ""
  }
}

function getMapSpaceBelowClass(value: string) {
  if (value === "none") return "pb-0"
  if (value === "small") return "pb-4"
  if (value === "medium") return "pb-8"
  if (value === "extra-large") return "pb-24"
  return "pb-12"
}

export function PageGoogleMapComponent({ values, editorPreview = false, style }: { values: BlockValues; editorPreview?: boolean; style?: CSSProperties }) {
  const embedUrl = getGoogleMapsEmbedUrl(values.embed || "")
  const isFullWidth = values.width === "full"
  const spacingClass = getMapSpaceBelowClass(values.spaceBelow || "large")
  if (!embedUrl) {
    return editorPreview ? (
      <div className={cn(spacingClass, !isFullWidth && "px-6 lg:px-8")} style={style}>
        <div className={cn("flex min-h-[280px] items-center justify-center border border-dashed border-border bg-secondary/40 px-6 text-center text-sm text-muted-foreground", isFullWidth ? "rounded-none border-x-0" : "mx-auto max-w-7xl rounded-2xl")}>
          Edit this block and paste a Google Maps embed URL or iframe.
        </div>
      </div>
    ) : null
  }

  return (
    <div className={cn(spacingClass, !isFullWidth && "px-6 lg:px-8")} style={style}>
      <div className={cn("min-w-0 overflow-hidden border border-border bg-secondary", isFullWidth ? "w-full rounded-none border-x-0" : "mx-auto max-w-7xl rounded-2xl")}>
        <iframe
          src={embedUrl}
          title={values.title || "Google Maps location"}
          className={cn("block w-full", editorPreview && "pointer-events-none")}
          style={{ height: values.height?.trim() || "420px" }}
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
          allowFullScreen
        />
      </div>
    </div>
  )
}

export function PageImageSection({ values }: { values: BlockValues }) {
  const width = values.width === "full" ? "max-w-none" : values.width === "narrow" ? "max-w-2xl" : "max-w-4xl"
  const align = values.align === "left" ? "mr-auto" : values.align === "right" ? "ml-auto" : "mx-auto"

  if (!values.imageUrl) return null

  return (
    <section className="px-6 py-10 lg:px-8">
      <figure className={cn(width, align)}>
        <ShopImage unoptimized={!values.imageUrl.startsWith("/api/uploads/") && !values.imageUrl.startsWith("/images/")} width={1200} height={800} sizes="100vw"
          src={values.imageUrl}
          alt={values.alt?.trim() || values.caption?.trim() || "Page image"}
          className={cn("h-auto w-full border border-border shadow-sm", getImageRadiusClass("2xl"), getImageFitClass("cover"))}
        />
        {values.caption ? <figcaption className="mt-3 text-sm text-muted-foreground">{values.caption}</figcaption> : null}
      </figure>
    </section>
  )
}

export function PageButtonSection({ values }: { values: BlockValues }) {
  if (!values.label || !values.url) return null

  const align = values.align === "left" ? "justify-start" : values.align === "right" ? "justify-end" : "justify-center"
  const variant =
    values.variant === "outline" || values.variant === "secondary" || values.variant === "ghost"
      ? values.variant
      : "default"

  return (
    <section className="px-6 py-8 lg:px-8">
      <div className={cn("mx-auto flex max-w-5xl", align)}>
        <Link href={values.url} className={buttonVariants({ variant, size: "lg" })}>
          {values.label}
        </Link>
      </div>
    </section>
  )
}

export function PageGridSection({
  values,
  children,
  style,
}: {
  values: BlockValues
  children: ReactNode
  style?: CSSProperties
}) {
  const areaCount = Math.max(2, Math.min(6, Number.parseInt(values.areaCount || "2", 10) || 2))
  const direction = values.direction === "rows" ? "rows" : "columns"

  return (
    <section className="px-6 py-12 lg:px-8" style={style}>
      <div className={cn("mx-auto grid max-w-7xl gap-6", getGridClasses(direction, areaCount))}>{children}</div>
    </section>
  )
}
