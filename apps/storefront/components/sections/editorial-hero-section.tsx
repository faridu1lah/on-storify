import Image from "next/image"
import { cn } from "@/lib/utils"
import Link from "next/link"
import { ArrowRight } from "lucide-react"
import { Button } from "@/components/ui/button"

type EditorialHeroSectionProps = {
  style?: React.CSSProperties
  image?: string
  imageAlt?: string
  imagePosition?: "left" | "right"
  imageBadgeText?: string
  eyebrow?: string
  title?: string
  description?: string
  detailTitle?: string
  detailText?: string
  primaryButtonLabel?: string
  primaryButtonUrl?: string
  secondaryButtonLabel?: string
  secondaryButtonUrl?: string
}

export function EditorialHeroSection({
  style,
  image = "/images/collection-wedding.jpg",
  imageAlt = "Elegant Afghan dress portrait",
  imagePosition = "right",
  imageBadgeText = "Modern Hero",
  eyebrow = "New Season",
  title = "A clean, modern hero for more minimal pages.",
  description = "Use a simple composition with strong typography, one image, and clear actions.",
  detailTitle = "Minimal by design",
  detailText = "A quieter hero style that feels lighter and more contemporary.",
  primaryButtonLabel = "Explore Collection",
  primaryButtonUrl = "/shop",
  secondaryButtonLabel = "Read More",
  secondaryButtonUrl = "/about",
}: EditorialHeroSectionProps) {
  const resolvedImageAlt = imageAlt.trim() || `${title || eyebrow || "Featured collection"} editorial image`

  return (
    <section className="bg-background px-6 py-10 lg:px-8 lg:py-16" style={style}>
      <div className="mx-auto grid max-w-7xl items-center gap-8 lg:min-h-[620px] lg:grid-cols-[minmax(0,0.82fr)_minmax(0,1.18fr)]">
        <div className={cn("order-2", imagePosition === "right" ? "lg:order-1" : "lg:order-2")}>
          <div className="max-w-xl">
            {eyebrow ? (
              <p className="text-xs font-semibold uppercase tracking-[0.28em] text-primary">{eyebrow}</p>
            ) : null}
            {title ? (
              <h1 className="mt-5 font-serif text-5xl font-bold leading-[0.96] tracking-tight text-foreground md:text-6xl lg:text-7xl">
                {title}
              </h1>
            ) : null}
            {description ? (
              <p className="mt-6 max-w-lg text-base leading-8 text-muted-foreground md:text-lg">
                {description}
              </p>
            ) : null}

            {(primaryButtonLabel || secondaryButtonLabel) ? (
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                {primaryButtonLabel ? (
                  <Button asChild size="lg" className="rounded-full px-8">
                    <Link href={primaryButtonUrl}>
                      {primaryButtonLabel}
                      <ArrowRight className="ml-2 h-4 w-4" />
                    </Link>
                  </Button>
                ) : null}
                {secondaryButtonLabel ? (
                  <Button asChild variant="outline" size="lg" className="rounded-full px-8">
                    <Link href={secondaryButtonUrl}>{secondaryButtonLabel}</Link>
                  </Button>
                ) : null}
              </div>
            ) : null}

            {(detailTitle || detailText) ? (
              <div className="mt-10 border-l border-border pl-5">
                {detailTitle ? (
                  <p className="text-xs font-semibold uppercase tracking-[0.24em] text-primary">{detailTitle}</p>
                ) : null}
                {detailText ? (
                  <p className="mt-3 max-w-sm text-sm leading-7 text-muted-foreground">{detailText}</p>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>

        <div className={cn("order-1", imagePosition === "right" ? "lg:order-2" : "lg:order-1")}>
          <div className="relative aspect-[4/5] overflow-hidden rounded-[2rem] bg-secondary sm:aspect-[5/4] lg:min-h-[620px] lg:aspect-auto">
            <Image
              src={image}
              alt={resolvedImageAlt}
              fill
              preload
              sizes="(min-width: 1024px) 55vw, 100vw"
              className="object-cover"
            />
            <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(26,18,16,0.02)_0%,rgba(26,18,16,0.14)_100%)]" />

            {imageBadgeText ? (
              <div className="absolute bottom-5 left-5 rounded-full border border-white/25 bg-white/12 px-4 py-2 text-[11px] font-medium uppercase tracking-[0.28em] text-white backdrop-blur-sm">
                {imageBadgeText}
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  )
}
