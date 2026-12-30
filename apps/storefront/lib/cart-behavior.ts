import { shopStorageKey } from "@/lib/browser-storage"
export type StoreCartBehavior = "drawer" | "page"
const CART_BEHAVIOR_STORAGE_KEY = "store-cart-behavior"

export function getStoreCartBehavior(): StoreCartBehavior {
  if (typeof document !== "undefined") {
    const value = document.documentElement.dataset.cartBehavior
    if (value === "page" || value === "drawer") return value
  }
  if (typeof window !== "undefined") {
    const stored = window.localStorage.getItem(shopStorageKey(CART_BEHAVIOR_STORAGE_KEY))
    if (stored === "page" || stored === "drawer") return stored
  }
  return "drawer"
}

export function persistStoreCartBehavior(value: StoreCartBehavior) {
  if (typeof document !== "undefined") {
    document.documentElement.dataset.cartBehavior = value
  }
  if (typeof window !== "undefined") {
    window.localStorage.setItem(shopStorageKey(CART_BEHAVIOR_STORAGE_KEY), value)
  }
}
