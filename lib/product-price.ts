import type { Product } from "@/lib/types"

export function getProductVariant(product: Product, variantId?: string) {
  return variantId ? product.variants.find((variant) => variant.id === variantId) : undefined
}

export function getProductPrice(product: Product, variantId?: string): number {
  return getProductVariant(product, variantId)?.price ?? product.price
}
export function getProductStock(product: Product, variantId?: string): number {
  return getProductVariant(product, variantId)?.stock ?? (product.variants.length ? 0 : product.stock)
}
