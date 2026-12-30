import Image from "next/image"
import Link from "next/link"
import { ArrowRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

const values = [
  {
    title: "Heritage",
    description: "Every stitch carries generations of Afghan artistry and tradition.",
  },
  {
    title: "Craftsmanship",
    description: "Handcrafted with precision, using techniques passed down through centuries.",
  },
  {
    title: "Identity",
    description: "Designs that celebrate who you are and where you come from.",
  },
]

type AboutSectionProps = {
  className?: string
  imageSrc?: string
  imageAlt?: string
  imagePosition?: "left" | "right"
  eyebrow?: string
  title?: string
  bodyOne?: string
  bodyTwo?: string
  valueOneTitle?: string
  valueOneDescription?: string
  valueTwoTitle?: string
  valueTwoDescription?: string
  valueThreeTitle?: string
  valueThreeDescription?: string
  buttonLabel?: string
  buttonUrl?: string
  style?: React.CSSProperties
}

export function AboutSection({
  className,
  imageSrc = "/images/about-craft.jpg",
  imageAlt = "Traditional Afghan embroidery craftsmanship",
  imagePosition = "left",
  eyebrow = "Our Story",
  title = "Where Tradition Finds Its Future",
  bodyOne = "This store is built to celebrate craftsmanship, identity, and thoughtful design through pieces that feel timeless and personal.",
  bodyTwo = "Blending tradition with contemporary style, our pieces let you wear your culture with elegance, wherever you are in the world.",
  valueOneTitle = values[0].title,
  valueOneDescription = values[0].description,
  valueTwoTitle = values[1].title,
  valueTwoDescription = values[1].description,
  valueThreeTitle = values[2].title,
  valueThreeDescription = values[2].description,
  buttonLabel = "Learn More",
  buttonUrl = "/about",
  style,
}: AboutSectionProps) {
  const resolvedImageAlt = imageAlt.trim() || `${title || eyebrow || "Our story"} brand image`
  const resolvedValues = [
    { title: valueOneTitle, description: valueOneDescription },
    { title: valueTwoTitle, description: valueTwoDescription },
    { title: valueThreeTitle, description: valueThreeDescription },
  ].filter((value) => value.title || value.description)

  return (
    <section id="about" className={cn("bg-background py-24 lg:py-32", className)} style={style}>
      <div className="mx-auto max-w-7xl px-6 lg:px-8">
        <div className="grid items-center gap-16 lg:grid-cols-2 lg:gap-20">
          {/* Image */}
          <div className={cn("relative aspect-[4/5] overflow-hidden", imagePosition === "right" && "lg:order-2")}>
            <Image
              src={imageSrc}
              alt={resolvedImageAlt}
              fill
              className="object-cover"
              sizes="(min-width: 1024px) 50vw, 100vw"
            />
          </div>

          {/* Content */}
          <div className={cn(imagePosition === "right" && "lg:order-1")}>
            <p className="mb-3 text-xs font-medium uppercase tracking-[0.3em] text-accent">
              {eyebrow}
            </p>
            <h2 className="font-serif text-4xl font-bold leading-tight text-foreground md:text-5xl text-balance">
              {title}
            </h2>
            <p className="mt-6 text-base leading-relaxed text-muted-foreground">
              {bodyOne}
            </p>
            <p className="mt-4 text-base leading-relaxed text-muted-foreground">
              {bodyTwo}
            </p>

            {/* Values */}
            <div className="mt-10 flex flex-col gap-6">
              {resolvedValues.map((value) => (
                <div key={value.title} className="flex gap-4">
                  <div className="mt-1 h-px w-8 shrink-0 bg-accent" />
                  <div>
                    <h3 className="text-sm font-semibold uppercase tracking-wider text-foreground">
                      {value.title}
                    </h3>
                    <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                      {value.description}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            <Button
              asChild
              className="mt-10 bg-primary px-8 text-sm font-medium uppercase tracking-widest text-primary-foreground hover:bg-primary/90"
            >
              <Link href={buttonUrl}>
                {buttonLabel}
                <ArrowRight className="ml-2 h-4 w-4" />
              </Link>
            </Button>
          </div>
        </div>
      </div>
    </section>
  )
}
