import Image from "next/image"
import Link from "next/link"
import { ArrowRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { useTranslations } from "next-intl"

type HeroSectionProps = {
  className?: string
  backgroundImage?: string
  backgroundAlt?: string
  eyebrow?: string
  title?: string
  description?: string
  primaryButtonLabel?: string
  primaryButtonUrl?: string
  secondaryButtonLabel?: string
  secondaryButtonUrl?: string
  showScrollIndicator?: boolean
  style?: React.CSSProperties
}

export function HeroSection({
  className,
  backgroundImage = "/images/collection-wedding.jpg",
  backgroundAlt = "Elegant Afghan and Desi dress with intricate embroidery",
  eyebrow = "Afghan & Desi Fashion",
  title = "Wear Your Culture with Elegance",
  description = "Preserving the beauty of traditional craftsmanship while redefining it for today's generation.",
  primaryButtonLabel = "Explore Collection",
  primaryButtonUrl = "/shop",
  secondaryButtonLabel = "Our Story",
  secondaryButtonUrl = "#about",
  showScrollIndicator = true,
  style,
}: HeroSectionProps) {
  const t = useTranslations("sections")
  const resolvedBackgroundAlt = backgroundAlt.trim() || `${title || eyebrow || "Featured collection"} hero image`

  return (
    <section className={cn("relative min-h-screen overflow-hidden", className)} style={style}>
      <div className="absolute inset-0">
        <Image
          src={backgroundImage}
          alt={resolvedBackgroundAlt}
          fill
          className="object-cover object-top"
          preload
          sizes="100vw"
        />
        <div className="absolute inset-0 bg-foreground/50" />
      </div>

      <div className="relative flex min-h-screen flex-col items-center justify-center px-6 text-center">
        {eyebrow ? (
          <p className="mb-4 text-sm font-medium uppercase tracking-[0.3em] text-secondary/80">
            {eyebrow}
          </p>
        ) : null}
        {title ? (
          <h1 className="max-w-4xl font-serif text-5xl font-bold leading-tight text-secondary md:text-7xl lg:text-8xl text-balance">
            {title}
          </h1>
        ) : null}
        {description ? (
          <p className="mt-6 max-w-xl text-base leading-relaxed text-secondary/80 md:text-lg">
            {description}
          </p>
        ) : null}
        {primaryButtonLabel || secondaryButtonLabel ? (
          <div className="mt-10 flex flex-col items-center gap-4 sm:flex-row">
            {primaryButtonLabel ? (
              <Button
                asChild
                size="lg"
                className="bg-primary px-8 text-sm font-medium uppercase tracking-widest text-primary-foreground hover:bg-primary/90"
              >
                <Link href={primaryButtonUrl}>
                  {primaryButtonLabel}
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Link>
              </Button>
            ) : null}
            {secondaryButtonLabel ? (
              <Button
                asChild
                variant="outline"
                size="lg"
                className="border-secondary/30 bg-transparent px-8 text-sm font-medium uppercase tracking-widest text-secondary hover:bg-secondary/10 hover:text-secondary"
              >
                <Link href={secondaryButtonUrl}>{secondaryButtonLabel}</Link>
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>

      {showScrollIndicator ? (
        <div className="absolute bottom-8 left-1/2 -translate-x-1/2">
          <div className="flex flex-col items-center gap-2">
            <span className="text-xs uppercase tracking-widest text-secondary/60">{t("scroll")}</span>
            <div className="h-12 w-px bg-secondary/30" />
          </div>
        </div>
      ) : null}
    </section>
  )
}
