import type { Product } from "@/lib/types"

export function filterFeaturedGridProducts(products: Product[], values: Record<string, string>) {
  const collectionProducts = values.collectionSlug
    ? products.filter((product) => product.collectionSlug === values.collectionSlug)
    : products
  const statuses = [
    values.showFeatured === "true" && ((product: Product) => product.isFeatured),
    values.showNew === "true" && ((product: Product) => product.isNew),
    values.showBestseller === "true" && ((product: Product) => product.isBestseller),
  ].filter((status): status is (product: Product) => boolean => Boolean(status))

  return statuses.length
    ? collectionProducts.filter((product) => statuses.some((status) => status(product)))
    : collectionProducts
}
