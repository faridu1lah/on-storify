"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { Heart } from "lucide-react"
import { ProductCard } from "@/components/product-card"
import { Button } from "@/components/ui/button"
import { useWishlist } from "@/lib/wishlist-context"
import type { Product } from "@/lib/types"
import { useTranslations } from "next-intl"

let wishlistBootstrapPromise: Promise<Product[]> | null = null
let wishlistBootstrapCache: Product[] | null = null

async function loadWishlistProductsOnce() {
  if (wishlistBootstrapCache) return wishlistBootstrapCache
  if (wishlistBootstrapPromise) return wishlistBootstrapPromise

  wishlistBootstrapPromise = (async () => {
    const response = await fetch("/api/account/wishlist", { cache: "no-store" }).catch(() => null)
    const data = (await response?.json().catch(() => null)) as { products?: Product[] } | null
    const nextProducts = response?.ok && Array.isArray(data?.products) ? data.products : []
    wishlistBootstrapCache = nextProducts
    wishlistBootstrapPromise = null
    return nextProducts
  })()

  return wishlistBootstrapPromise
}

export default function WishlistPage() {
  const t = useTranslations()
  const { hydrate } = useWishlist()
  const [products, setProducts] = useState<Product[]>([])

  useEffect(() => {
    void (async () => {
      const nextProducts = await loadWishlistProductsOnce()
      setProducts(nextProducts)
      hydrate(nextProducts.map((product) => product.id))
    })()
  }, [hydrate])

  return (
    <div>
      <h2 className="font-serif text-2xl font-bold text-foreground mb-6">{t("account.wishlist")}</h2>

      {products.length === 0 ? (
        <div className="text-center py-16">
          <Heart className="h-12 w-12 text-muted-foreground/30 mx-auto mb-4" />
          <p className="text-muted-foreground mb-4">{t("account.emptyWishlist")}</p>
          <Button asChild className="bg-primary text-primary-foreground hover:bg-primary/90 text-sm font-medium uppercase tracking-widest">
            <Link href="/shop">{t("account.browseCollection")}</Link>
          </Button>
        </div>
      ) : (
        <>
          <p className="text-sm text-muted-foreground mb-8">
            {products.length} {t("account.saved")} {products.length === 1 ? t("cart.item") : t("cart.items")}
          </p>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {products.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </>
      )}
    </div>
  )
}
