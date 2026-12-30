"use client"
import Link from "next/link"
import { Check, Heart, LoaderCircle, ShoppingBag } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import Image from "next/image"
import { useCart } from "@/lib/cart-context"
import { useIconFeedback } from "@/lib/use-icon-feedback"
import { useWishlist } from "@/lib/wishlist-context"
import type { Product } from "@/lib/types"
import { formatPrice } from "@/lib/money"
import { cn } from "@/lib/utils"
import { useTranslations } from "next-intl"
import { Stars } from "@/components/review-stars"
import { useStoreSettings } from "@/lib/store-settings-context"

interface ProductCardProps {
  product: Product
  imageSizes?: string
  className?: string
}

export function ProductCard({ product, className, imageSizes }: ProductCardProps) {
  const t = useTranslations()
  const { currency, language } = useStoreSettings()
  const { addItem } = useCart()
  const { toggle, isWishlisted } = useWishlist()
  const wishlisted = isWishlisted(product.id)
  const cartFeedback = useIconFeedback()
  const wishlistFeedback = useIconFeedback()
  const isSoldOut = product.stock <= 0
  const isLowStock = product.stock > 0 && product.stock < 5

  const handleAddToCart = (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    if (isSoldOut) return
    const variant = product.variants.find((item) => item.stock > 0)
    addItem(product, variant?.id ?? "", variant ? Object.values(variant.optionValues).join(" / ") : "")
    cartFeedback.trigger()
  }

  const handleWishlist = (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    toggle(product.id)
    wishlistFeedback.trigger()
  }

  function renderCartIcon() {
    if (cartFeedback.state === "loading") return <LoaderCircle className="h-4 w-4 animate-spin" />
    if (cartFeedback.state === "success") return <Check className="h-4 w-4" />
    return <ShoppingBag className="h-4 w-4" />
  }

  function renderWishlistIcon() {
    if (wishlistFeedback.state === "loading") return <LoaderCircle className="h-4 w-4 animate-spin" />
    if (wishlistFeedback.state === "success") return <Check className="h-4 w-4" />
    return <Heart className={cn("h-4 w-4", wishlisted && "fill-primary text-primary")} />
  }

  return (
    <div className={cn("group relative isolate", className)}>
      <div className="relative aspect-[3/4] overflow-hidden bg-card">
        <Image
          src={product.images[0]}
          alt={product.imageAlts[0] || product.name}
          fill
          className="object-cover transition-transform duration-700 group-hover:scale-105"
          sizes={imageSizes ?? "(min-width: 1280px) 300px, (min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw"}
        />
        <div className="absolute inset-0 bg-foreground/0 transition-colors duration-300 group-hover:bg-foreground/10" />
        {/* Badges */}
        <div className="absolute top-3 left-3 flex flex-col gap-1.5">
          {product.isNew && (
            <Badge className="bg-primary text-primary-foreground text-[10px] uppercase tracking-wider">
              {t("shop.badgeNew")}
            </Badge>
          )}
          {product.isBestseller && (
            <Badge className="bg-accent text-accent-foreground text-[10px] uppercase tracking-wider">
              {t("shop.badgeBestseller")}
            </Badge>
          )}
          {product.originalPrice && (
            <Badge className="bg-destructive text-destructive-foreground text-[10px] uppercase tracking-wider">
              {t("shop.badgeSale")}
            </Badge>
          )}
          {isSoldOut && (
            <Badge className="bg-foreground text-background text-[10px] uppercase tracking-wider">
              {t("shop.badgeSoldOut")}
            </Badge>
          )}
          {isLowStock && (
            <Badge className="bg-amber-400 text-foreground text-[10px] uppercase tracking-wider">
              {t("shop.only")} {product.stock} {t("shop.left")}
            </Badge>
          )}
        </div>
      </div>
      <div className="mt-4">
        <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
          {product.collectionSlug.replace(/-/g, " ")}
        </p>
        <h3 className="mt-1 text-base font-medium text-foreground">
          <Link href={`/shop/${product.slug}`} className="after:absolute after:inset-0 after:z-10 focus-visible:after:outline-2 focus-visible:after:outline-offset-4">
            {product.name}
          </Link>
        </h3>
        <div className="mt-1.5 flex items-center gap-1.5 text-xs text-muted-foreground">
          <Stars value={Math.round(product.ratingAverage ?? 0)} />
          <span>({product.reviewCount ?? 0})</span>
        </div>
        <div className="mt-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <p className="text-sm font-semibold text-primary">
              {formatPrice(product.price, currency, language)}
            </p>
            {product.originalPrice && (
              <p className="text-sm text-muted-foreground line-through">
                {formatPrice(product.originalPrice, currency, language)}
              </p>
            )}
          </div>
          <div className="relative z-20 flex items-center gap-1.5">
            <Button
              type="button"
              size="icon"
              variant="outline"
              className="h-8 w-8 hover:bg-primary hover:text-primary-foreground"
              onClick={handleWishlist}
              aria-pressed={wishlisted}
              aria-label={`${wishlisted ? t("product.removeWishlist") : t("product.addWishlist")} – ${product.name}`}
            >
              {renderWishlistIcon()}
            </Button>
            <Button
              type="button"
              size="icon"
              variant="outline"
              className="h-8 w-8 hover:bg-primary hover:text-primary-foreground disabled:pointer-events-none disabled:opacity-50"
              onClick={handleAddToCart}
              aria-label={`${isSoldOut ? t("product.soldOut") : t("product.addToCart")} – ${product.name}`}
              disabled={isSoldOut}
            >
              {renderCartIcon()}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
