import Image from "next/image"
import Link from "next/link"
import { ArrowRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

type WeddingCtaProps = {
  className?: string
  eyebrow?: string
  title?: string
  description?: string
  primaryButtonLabel?: string
  primaryButtonUrl?: string
  secondaryButtonLabel?: string
  secondaryButtonUrl?: string
  imageSrc?: string
  imageAlt?: string
  imagePosition?: "left" | "right"
  style?: React.CSSProperties
}

export function WeddingCta({
  className,
  eyebrow = "Discover More",
  title = "Explore What We Have to Offer",
  description = "Highlight a collection, service, or story with supporting text and clear actions for your visitors.",
  primaryButtonLabel = "Learn More",
  primaryButtonUrl = "/about",
  secondaryButtonLabel = "View Collection",
  secondaryButtonUrl = "/shop",
  imageSrc = "/images/collection-wedding.jpg",
  imageAlt = "Featured collection",
  imagePosition = "right",
  style,
}: WeddingCtaProps) {
  const resolvedImageAlt = imageAlt.trim() || `${title || eyebrow || "Featured collection"} image`

  return (
    <section id="wedding" className={cn("relative overflow-hidden bg-foreground py-24 lg:py-32", className)} style={style}>
      <div className="mx-auto max-w-7xl px-6 lg:px-8">
        <div className="grid items-center gap-12 lg:grid-cols-2 lg:gap-20">
          {/* Content */}
          <div className={cn("order-2", imagePosition === "right" ? "lg:order-1" : "lg:order-2")}>
            <p className="mb-3 text-xs font-medium uppercase tracking-[0.3em] text-accent">
              {eyebrow}
            </p>
            <h2 className="font-serif text-4xl font-bold leading-tight text-background md:text-5xl text-balance">
              {title}
            </h2>
            <p className="mt-6 text-base leading-relaxed text-background/60">
              {description}
            </p>
            <div className="mt-10 flex flex-col gap-4 sm:flex-row">
              <Button
                asChild
                size="lg"
                className="bg-accent px-8 text-sm font-medium uppercase tracking-widest text-foreground hover:bg-accent/90"
              >
                <Link href={primaryButtonUrl}>
                  {primaryButtonLabel}
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Link>
              </Button>
              <Button
                asChild
                variant="outline"
                size="lg"
                className="border-background/20 bg-transparent px-8 text-sm font-medium uppercase tracking-widest text-background hover:bg-background/10 hover:text-background"
              >
                <Link href={secondaryButtonUrl}>{secondaryButtonLabel}</Link>
              </Button>
            </div>
          </div>

          {/* Image */}
          <div className={cn("relative order-1 aspect-[4/5] overflow-hidden", imagePosition === "right" ? "lg:order-2" : "lg:order-1")}>
            <Image
              src={imageSrc}
              alt={resolvedImageAlt}
              fill
              className="object-cover"
              sizes="(min-width: 1024px) 50vw, 100vw"
            />
          </div>
        </div>
      </div>
    </section>
  )
}
