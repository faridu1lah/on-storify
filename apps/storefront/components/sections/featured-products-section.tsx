import Link from "next/link"
import { Button } from "@/components/ui/button"
import { ProductCard } from "@/components/product-card"
import type { Product } from "@/lib/types"
import { cn } from "@/lib/utils"

type FeaturedProductsSectionProps = {
  products: Product[]
  eyebrow?: string
  title?: string
  buttonLabel?: string
  buttonUrl?: string
  className?: string
  style?: React.CSSProperties
}

export function FeaturedProductsSection({
  products,
  eyebrow = "Featured",
  title = "New Arrivals",
  buttonLabel = "View All Products",
  buttonUrl = "/shop",
  className,
  style,
}: FeaturedProductsSectionProps) {
  return (
    <section className={cn("bg-secondary py-24 lg:py-32", className)} style={style}>
      <div className="mx-auto max-w-7xl px-6 lg:px-8">
        <div className="mb-16 lg:mb-20">
          <div>
            <p className="mb-3 text-xs font-medium uppercase tracking-[0.3em] text-accent">{eyebrow}</p>
            <h2 className="font-serif text-4xl font-bold text-foreground md:text-5xl">{title}</h2>
          </div>
        </div>

        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          {products.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>

        <div className="mt-12 flex justify-end lg:mt-16">
          <Button
            asChild
            variant="outline"
            className="border-foreground/20 bg-transparent text-sm font-medium uppercase tracking-widest text-foreground hover:bg-foreground hover:text-background"
          >
            <Link href={buttonUrl}>{buttonLabel}</Link>
          </Button>
        </div>
      </div>
    </section>
  )
}
