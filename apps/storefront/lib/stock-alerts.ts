import type { Product } from "@/lib/types"

export const lowStockThreshold = 5

export function stockAlerts(product: Pick<Product, "stock" | "variants">) {
  if (!product.variants.length) {
    return product.stock <= lowStockThreshold ? [{ label: "", stock: product.stock }] : []
  }
  return product.variants
    .filter(variant => variant.stock <= lowStockThreshold)
    .map(variant => ({
      label: Object.entries(variant.optionValues).map(([key, value]) => `${key}: ${value}`).join(" · ") || variant.sku || variant.id,
      stock: variant.stock,
    }))
    .sort((a, b) => a.stock - b.stock)
}
