import { shopStorageKey } from "@/lib/browser-storage"
import type { CartItem } from "@/lib/types"

export const discountKey = "store-checkout-discount-code"

export function storeDiscount(code?: string) {
  if (code) localStorage.setItem(shopStorageKey(discountKey), code)
  else localStorage.removeItem(shopStorageKey(discountKey))
  window.dispatchEvent(new Event("checkout-discount"))
}

export function remainingCart(current: CartItem[], purchased: CartItem[]) {
  return current.flatMap(item => {
    const line = purchased.find(other => other.product.id === item.product.id &&
      (other.variantId || "") === (item.variantId || ""))
    if (!line) return [item]
    const quantity = item.quantity - line.quantity
    return quantity > 0 ? [{ ...item, quantity }] : []
  })
}
