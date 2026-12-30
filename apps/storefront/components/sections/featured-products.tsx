import { FeaturedProductsSection } from "@/components/sections/featured-products-section"
import { getFeaturedProducts } from "@/lib/services/products.service"

export async function FeaturedProducts({ className }: { className?: string }) {
  const featured = await getFeaturedProducts()
  return <FeaturedProductsSection products={featured} className={className} />
}
