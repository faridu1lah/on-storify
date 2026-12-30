"use client"
import { shopStorageKey } from "@/lib/browser-storage"


import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from "react"
import { remainingCart } from "@/lib/checkout-cart"
import { useSession } from "@/lib/session-context"
import type { Product, CartItem } from "@/lib/types"
import { getProductPrice, getProductStock } from "@/lib/product-price"

interface CartContextType {
  items: CartItem[]
  addItem: (product: Product, variantId: string, variantLabel: string, quantity?: number) => void
  removeItem: (productId: string, variantId: string, variantLabel: string) => void
  updateQuantity: (productId: string, variantId: string, variantLabel: string, quantity: number) => void
  completePurchase: (purchased: CartItem[]) => void
  itemCount: number
  total: number
}

const CartContext = createContext<CartContextType | undefined>(undefined)
const CART_STORAGE_KEY = "store-cart"

function clampQuantityToStock(quantity: number, stock: number) {
  return Math.max(0, Math.min(quantity, stock))
}

function sameVariant(left?: string, right?: string) {
  return (left || "") === (right || "")
}

function mergeItem(prev: CartItem[], next: CartItem): CartItem[] {
  const stock = getProductStock(next.product, next.variantId)
  if (stock <= 0) {
    return prev
  }

  const existingIdx = prev.findIndex(
    (i) => i.product.id === next.product.id && sameVariant(i.variantId, next.variantId)
  )

  if (existingIdx > -1) {
    const updated = [...prev]
    const nextQuantity = clampQuantityToStock(updated[existingIdx].quantity + next.quantity, stock)
    if (nextQuantity <= 0) {
      return prev.filter((_, index) => index !== existingIdx)
    }
    updated[existingIdx] = {
      ...updated[existingIdx],
      quantity: nextQuantity,
    }
    return updated
  }

  return [...prev, { ...next, quantity: clampQuantityToStock(next.quantity, stock) }]
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([])
  const [hydrated, setHydrated] = useState(false)
  const { isAuthenticated, isLoaded } = useSession()

  useEffect(() => {
    if (!isLoaded) return

    void (async () => {
      let localItems: CartItem[] = []
      try {
        const stored = localStorage.getItem(shopStorageKey(CART_STORAGE_KEY))
        if (stored) {
          localItems = JSON.parse(stored)
        }
      } catch {
        localItems = []
      }

      if (!isAuthenticated) {
        setItems(localItems)
        setHydrated(true)
        return
      }

      const response = await fetch("/api/account/cart", { cache: "no-store" }).catch(() => null)
      if (!response?.ok) {
        setItems(localItems)
        setHydrated(true)
        return
      }

      const data = (await response.json().catch(() => null)) as { items?: CartItem[] } | null
      const serverItems = data?.items ?? []
      const mergedItems = localItems.reduce((acc, item) => mergeItem(acc, item), serverItems)

      setItems(mergedItems)

      if (localItems.length > 0) {
        for (const item of mergedItems) {
          await fetch("/api/account/cart", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              productId: item.product.id,
              variantId: item.variantId,
              quantity: item.quantity,
            }),
          }).catch(() => null)
        }
        localStorage.removeItem(shopStorageKey(CART_STORAGE_KEY))
      }

      setHydrated(true)
    })()
  }, [isAuthenticated, isLoaded])

  useEffect(() => {
    if (hydrated && !isAuthenticated) {
      localStorage.setItem(shopStorageKey(CART_STORAGE_KEY), JSON.stringify(items))
    }
  }, [items, hydrated, isAuthenticated])

  const addItem = useCallback(
    (product: Product, variantId: string, variantLabel: string, quantity = 1) => {
      if (getProductStock(product, variantId) <= 0) return

      window.dispatchEvent(new CustomEvent<CartItem>("cart-item-added", {
        detail: { product, variantId: variantId || undefined, variantLabel, quantity },
      }))

      setItems((prev) => {
        const next = mergeItem(prev, { product, variantId: variantId || undefined, variantLabel, quantity })

        if (isAuthenticated) {
          const current = next.find((i) => i.product.id === product.id && sameVariant(i.variantId, variantId))
          if (current) {
            void fetch("/api/account/cart", {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                productId: product.id,
                variantId: variantId || undefined,
                quantity: current.quantity,
              }),
            })
          }
        }

        return next
      })
    },
    [isAuthenticated]
  )

  const removeItem = useCallback(
    (productId: string, variantId: string, _variantLabel: string) => {
      setItems((prev) => prev.filter((i) => !(i.product.id === productId && sameVariant(i.variantId, variantId))))

      if (isAuthenticated) {
        void fetch("/api/account/cart", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ productId, variantId: variantId || undefined }),
        })
      }
    },
    [isAuthenticated]
  )

  const updateQuantity = useCallback(
    (productId: string, variantId: string, _variantLabel: string, quantity: number) => {
      if (quantity <= 0) {
        removeItem(productId, variantId, "")
        return
      }

      setItems((prev) => {
        let changed = false
        const next = prev.flatMap((i) => {
          if (i.product.id === productId && sameVariant(i.variantId, variantId)) {
            const nextQuantity = clampQuantityToStock(quantity, getProductStock(i.product, i.variantId))
            changed = true
            if (nextQuantity <= 0) {
              return []
            }
            return [{ ...i, quantity: nextQuantity }]
          }
          return [i]
        })

        if (changed && isAuthenticated) {
          const updated = next.find((i) => i.product.id === productId && sameVariant(i.variantId, variantId))
          void fetch("/api/account/cart", {
            method: updated ? "PUT" : "DELETE",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              productId,
              variantId: variantId || undefined,
              ...(updated ? { quantity: updated.quantity } : {}),
            }),
          })
        }

        return next
      })
    },
    [isAuthenticated, removeItem]
  )

  const completePurchase = useCallback((purchased: CartItem[]) => {
    if (!isAuthenticated) {
      // Persist before the browser leaves for hosted payment.
      try {
        const saved = localStorage.getItem(shopStorageKey(CART_STORAGE_KEY))
        const latest = saved ? JSON.parse(saved) : items
        const remaining = remainingCart(Array.isArray(latest) ? latest : items, purchased)
        localStorage.setItem(shopStorageKey(CART_STORAGE_KEY), JSON.stringify(remaining))
        setItems(remaining)
        return
      } catch {
        // Keep navigation working if browser storage is unavailable.
      }
    }
    setItems(current => remainingCart(current, purchased))
  }, [items, isAuthenticated])

  const itemCount = items.reduce((sum, i) => sum + i.quantity, 0)
  const total = items.reduce((sum, i) => sum + getProductPrice(i.product, i.variantId) * i.quantity, 0)

  return (
    <CartContext.Provider value={{ items, addItem, removeItem, updateQuantity, completePurchase, itemCount, total }}>
      {children}
    </CartContext.Provider>
  )
}

export function useCart() {
  const ctx = useContext(CartContext)
  if (!ctx) throw new Error("useCart must be used within CartProvider")
  return ctx
}
