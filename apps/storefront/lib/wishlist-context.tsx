"use client"
import { shopStorageKey } from "@/lib/browser-storage"


import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react"
import { usePathname } from "next/navigation"
import { useSession } from "@/lib/session-context"

interface WishlistContextType {
  items: string[]
  toggle: (productId: string) => void
  isWishlisted: (productId: string) => boolean
  hydrate: (productIds: string[]) => void
  clear: () => void
}

const WishlistContext = createContext<WishlistContextType | undefined>(undefined)

function shouldHydrateWishlistForPath(pathname: string) {
  return (
    pathname === "/" ||
    pathname === "/shop" ||
    pathname.startsWith("/shop/") ||
    pathname.startsWith("/collections/")
  )
}

export function WishlistProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<string[]>([])
  const [hydrated, setHydrated] = useState(false)
  const pathname = usePathname()
  const { isAuthenticated, isLoaded } = useSession()

  useEffect(() => {
    if (!isLoaded) return

    void (async () => {
      let localItems: string[] = []
      try {
        const stored = localStorage.getItem(shopStorageKey("store-wishlist"))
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

      if (!shouldHydrateWishlistForPath(pathname)) {
        setItems(localItems)
        setHydrated(true)
        return
      }

      const response = await fetch("/api/account/wishlist", { cache: "no-store" }).catch(() => null)
      if (!response?.ok) {
        setItems(localItems)
        setHydrated(true)
        return
      }

      const data = (await response.json().catch(() => null)) as { productIds?: string[] } | null
      const mergedItems = Array.from(new Set([...(data?.productIds ?? []), ...localItems]))
      setItems(mergedItems)

      if (localItems.length > 0) {
        for (const productId of localItems) {
          await fetch("/api/account/wishlist", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ productId }),
          }).catch(() => null)
        }
        localStorage.removeItem(shopStorageKey("store-wishlist"))
      }

      setHydrated(true)
    })()
  }, [isAuthenticated, isLoaded, pathname])

  useEffect(() => {
    if (hydrated && !isAuthenticated) {
      localStorage.setItem(shopStorageKey("store-wishlist"), JSON.stringify(items))
    }
  }, [hydrated, isAuthenticated, items])

  const toggle = useCallback(
    (productId: string) => {
      setItems((prev) => {
        const exists = prev.includes(productId)
        const next = exists ? prev.filter((id) => id !== productId) : [...prev, productId]

        if (isAuthenticated) {
          void fetch("/api/account/wishlist", {
            method: exists ? "DELETE" : "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ productId }),
          })
        }

        return next
      })
    },
    [isAuthenticated]
  )

  const isWishlisted = useCallback((productId: string) => items.includes(productId), [items])

  const hydrate = useCallback((productIds: string[]) => {
    setItems(Array.from(new Set(productIds)))
    setHydrated(true)
  }, [])

  const clear = useCallback(() => {
    setItems([])
    if (!isAuthenticated) {
      localStorage.removeItem(shopStorageKey("store-wishlist"))
    }
  }, [isAuthenticated])

  return <WishlistContext.Provider value={{ items, toggle, isWishlisted, hydrate, clear }}>{children}</WishlistContext.Provider>
}

export function useWishlist() {
  const ctx = useContext(WishlistContext)
  if (!ctx) throw new Error("useWishlist must be used within WishlistProvider")
  return ctx
}
