import Image from "next/image"
import Link from "next/link"
import { ArrowRight } from "lucide-react"
import type { Collection } from "@/lib/types"
import { cn } from "@/lib/utils"
import { useTranslations } from "next-intl"

type CollectionsShowcaseSectionProps = {
  collections: Collection[]
  className?: string
  eyebrow?: string
  title?: string
  description?: string
  style?: React.CSSProperties
}

export function CollectionsShowcaseSection({
  collections,
  className,
  eyebrow = "Our Collections",
  title = "Tradition Meets Contemporary",
  description = "Each collection is a tribute to Afghan artistry, meticulously crafted with attention to every stitch and detail.",
  style,
}: CollectionsShowcaseSectionProps) {
  const t = useTranslations("sections")
  return (
    <section id="collections" className={cn("bg-background py-24 lg:py-32", className)} style={style}>
      <div className="mx-auto max-w-7xl px-6 lg:px-8">
        <div className="mb-16 text-center lg:mb-20">
          <p className="mb-3 text-xs font-medium uppercase tracking-[0.3em] text-accent">{eyebrow}</p>
          <h2 className="font-serif text-4xl font-bold text-foreground md:text-5xl lg:text-6xl text-balance">
            {title}
          </h2>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-muted-foreground">
            {description}
          </p>
        </div>

        <div className="grid gap-8 md:grid-cols-3">
          {collections.map((collection) => (
            <Link key={collection.slug} href={`/collections/${collection.slug}`} className="group relative overflow-hidden">
              <div className="relative aspect-[3/4] overflow-hidden">
                <Image
                  src={collection.image}
                  alt={collection.title}
                  fill
                  className="object-cover transition-transform duration-700 group-hover:scale-105"
                  sizes="(min-width: 768px) 33vw, 100vw"
                />
                <div className="absolute inset-0 bg-foreground/30 transition-colors duration-500 group-hover:bg-foreground/40" />
              </div>
              <div className="absolute inset-0 flex flex-col justify-end p-8">
                <p className="text-xs font-medium uppercase tracking-widest text-secondary/70">{t("pieces", { count: collection.count })}</p>
                <h3 className="mt-2 font-serif text-2xl font-bold text-secondary lg:text-3xl">{collection.title}</h3>
                <p className="mt-1 text-sm text-secondary/80">{collection.description}</p>
                <div className="mt-4 flex items-center gap-2 text-sm font-medium uppercase tracking-wider text-accent">
                  <span>{t("explore")}</span>
                  <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
                </div>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  )
}
