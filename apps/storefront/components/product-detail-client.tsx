"use client"

import { useState } from "react"
import { Check, Heart, LoaderCircle, Minus, Plus, RotateCcw, Share2, Shield, ShoppingBag, Truck } from "lucide-react"
import { ProductCard } from "@/components/product-card"
import { ProductReviews, ProductReviewSummaryLink } from "@/components/product-reviews"
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav"
import { Button } from "@/components/ui/button"
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"
import Image from "next/image"
import { useCart } from "@/lib/cart-context"
import { useIconFeedback } from "@/lib/use-icon-feedback"
import { useWishlist } from "@/lib/wishlist-context"
import type { Product } from "@/lib/types"
import { useFormatPrice } from "@/lib/store-settings-context"
import { getProductPrice, getProductStock } from "@/lib/product-price"
import { sanitizeHtml } from "@/lib/sanitize-html"
import { cn } from "@/lib/utils"
import { toast } from "sonner"
import { useTranslations } from "next-intl"

export function ProductDetailClient({ product, related }: { product: Product; related: Product[] }) {
  const formatPrice = useFormatPrice()
  const t = useTranslations()
  const { addItem } = useCart()
  const { toggle, isWishlisted } = useWishlist()
  const initialVariant = product.variants.find((variant) => variant.stock > 0) ?? product.variants[0]

  const [selectedImage, setSelectedImage] = useState(0)
  const [selectedOptions, setSelectedOptions] = useState<Record<string, string>>(initialVariant?.optionValues ?? {})
  const selectedVariant = product.variants.find((variant) =>
    Object.entries(variant.optionValues).every(([name, value]) => selectedOptions[name] === value) &&
    Object.keys(selectedOptions).every((name) => variant.optionValues[name] === selectedOptions[name])
  )
  const selectedVariantId = selectedVariant?.id ?? ""
  const selectedPrice = getProductPrice(product, selectedVariantId)
  const [quantity, setQuantity] = useState(1)

  const wishlisted = isWishlisted(product.id)
  const cartFeedback = useIconFeedback()
  const wishlistFeedback = useIconFeedback()
  const selectedStock = getProductStock(product, selectedVariantId)
  const isSoldOut = selectedStock <= 0
  const safeDescription = sanitizeHtml(product.description)
  const optionNames = Array.from(new Set(product.variants.flatMap((variant) => Object.keys(variant.optionValues))))
    .sort((left, right) => {
      const leftIndex = product.options?.findIndex((option) => option.name === left) ?? -1
      const rightIndex = product.options?.findIndex((option) => option.name === right) ?? -1
      return (leftIndex < 0 ? Number.MAX_SAFE_INTEGER : leftIndex) - (rightIndex < 0 ? Number.MAX_SAFE_INTEGER : rightIndex)
    })

  function handleAddToCart() {
    if (isSoldOut) return
    const variant = product.variants.find(v => v.id === selectedVariantId)
    addItem(product, selectedVariantId, variant ? Object.entries(variant.optionValues).map(([k,v]) => `${k}: ${v}`).join(", ") : "", quantity)
    cartFeedback.trigger()
  }

  async function handleShare() {
    const shareUrl = typeof window !== "undefined" ? window.location.href : ""

    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: product.name,
          text: t("product.shareText", { name: product.name }),
          url: shareUrl,
        })
      } catch {
        // Ignore cancelled share actions.
      }
      return
    }

    try {
      await navigator.clipboard.writeText(shareUrl)
      toast.success(t("product.linkCopied"))
    } catch {
      toast.error(t("product.copyFailed"))
    }
  }

  function renderCartIcon() {
    if (cartFeedback.state === "loading") return <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />
    if (cartFeedback.state === "success") return <Check className="mr-2 h-4 w-4" />
    return <ShoppingBag className="h-4 w-4 mr-2" />
  }

  function renderWishlistIcon() {
    if (wishlistFeedback.state === "loading") return <LoaderCircle className="h-4 w-4 animate-spin" />
    if (wishlistFeedback.state === "success") return <Check className="h-4 w-4" />
    return <Heart className={cn("h-4 w-4", wishlisted && "fill-primary")} />
  }

  return (
    <main className="pt-20">
      <div className="mx-auto max-w-7xl px-6 py-8 lg:px-8 lg:py-12">
        <BreadcrumbNav
          items={[
            { label: t("product.home"), href: "/" },
            { label: t("product.shop"), href: "/shop" },
            { label: product.name },
          ]}
        />

        <div className="mt-8 flex flex-col gap-12 lg:flex-row lg:gap-16">
          <div className="flex-1">
            <div className="relative aspect-3.5/4 overflow-hidden bg-card">
              <Image
                src={product.images[selectedImage]}
                alt={product.imageAlts[selectedImage] || product.name}
                fill
                className="object-cover object-top"
                sizes="(min-width: 1280px) 704px, (min-width: 1024px) calc(100vw - 576px), calc(100vw - 48px)"
                preload={selectedImage === 0}
              />
              {product.originalPrice && (
                <span className="absolute top-4 left-4 bg-destructive text-destructive-foreground text-xs font-medium uppercase tracking-wider px-3 py-1">
                  {t("shop.badgeSale")}
                </span>
              )}
              {isSoldOut && (
                <span className="absolute top-4 right-4 bg-foreground px-3 py-1 text-xs font-medium uppercase tracking-wider text-background">
                  {t("shop.badgeSoldOut")}
                </span>
              )}
            </div>
            {product.images.length > 1 && (
              <div className="mt-4 flex gap-3">
                {product.images.map((img, i) => (
                  <button
                    key={img + i}
                    aria-pressed={selectedImage === i}
                    onClick={() => setSelectedImage(i)}
                    className={cn(
                      "relative h-20 w-20 overflow-hidden border-2 transition-colors",
                      selectedImage === i ? "border-primary" : "border-transparent hover:border-border"
                    )}
                  >
                    <Image src={img} alt={product.imageAlts[i] || `${product.name} (${i + 1})`} fill className="object-cover" sizes="80px" />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex-1 lg:max-w-md">
            <p className="text-xs font-medium uppercase tracking-[0.3em] text-accent">
              {product.collectionSlug.replace(/-/g, " ")}
            </p>
            <h1 className="mt-2 font-serif text-md font-bold text-foreground text-balance">{product.name}</h1>
            <ProductReviewSummaryLink productId={product.id} />
            <div className="mt-4 flex items-center gap-3">
              <p className="text-2xl font-bold text-primary">{formatPrice(selectedPrice)}</p>
              {product.originalPrice && <p className="text-lg text-muted-foreground line-through">{formatPrice(product.originalPrice)}</p>}
            </div>
            <p className="mt-3 text-sm text-muted-foreground">
              {isSoldOut ? t("product.soldOut") : selectedStock < 5 ? t("product.onlyLeft", { count: selectedStock }) : t("product.inStock")}
            </p>

            {product.variants.length > 0 ? (
              <div className="mt-8 space-y-5">
                {optionNames.map((optionName) => {
                  const definition = product.options?.find((option) => option.name === optionName)
                  const values = Array.from(new Set(product.variants.map((variant) => variant.optionValues[optionName]).filter(Boolean)))
                  return (
                    <div key={optionName}>
                      <h2 className="mb-3 text-xs font-semibold uppercase tracking-widest text-foreground">{optionName}</h2>
                      <div className="flex flex-wrap gap-2">
                        {values.map((value) => {
                          const selected = selectedOptions[optionName] === value
                          const availableVariants = product.variants.filter((variant) =>
                            variant.stock > 0 && variant.optionValues[optionName] === value
                          )
                          const available = availableVariants.length > 0
                          const colorCode = definition?.type === "color" ? definition.values.find((item) => item.label === value)?.colorCode : undefined
                          return (
                            <button
                              key={value}
                              type="button"
                              aria-label={`${optionName}: ${value}`}
                              aria-pressed={selected}
                              disabled={!available}
                              onClick={() => {
                                const closestVariant = availableVariants.find((variant) =>
                                  Object.entries(selectedOptions).every(([name, selectedValue]) => name === optionName || variant.optionValues[name] === selectedValue)
                                ) ?? availableVariants[0]
                                if (closestVariant) setSelectedOptions(closestVariant.optionValues)
                                setQuantity(1)
                              }}
                              className={cn(
                                "inline-flex h-10 min-w-11 items-center justify-center gap-2 border px-4 text-sm font-medium transition-colors",
                                selected ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background text-foreground hover:border-foreground",
                                !available && "cursor-not-allowed opacity-40 line-through"
                              )}
                            >
                              {colorCode ? <span className="h-4 w-4 rounded-full border border-black/15" style={{backgroundColor: colorCode}}/> : null}
                              {value}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  )
                })}
              </div>
            ) : null}

            <div className="mt-6">
              <h2 className="text-xs font-semibold uppercase tracking-widest text-foreground mb-3">{t("product.quantity")}</h2>
              <div className="flex items-center border border-border w-fit">
                <button
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="h-10 w-10 flex items-center justify-center text-foreground hover:bg-secondary transition-colors"
                  aria-label={t("product.decreaseQuantity")}
                  disabled={isSoldOut}
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="h-10 w-12 flex items-center justify-center text-sm font-medium text-foreground border-x border-border">
                  {quantity}
                </span>
                <button
                  onClick={() => setQuantity((q) => Math.min(selectedStock, q + 1))}
                  className="h-10 w-10 flex items-center justify-center text-foreground hover:bg-secondary transition-colors"
                  aria-label={t("product.increaseQuantity")}
                  disabled={isSoldOut || quantity >= selectedStock}
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="mt-8 flex gap-3">
              <Button
                size="lg"
                className="flex-1 bg-primary text-primary-foreground hover:bg-primary/90 text-sm font-medium uppercase tracking-widest disabled:pointer-events-none disabled:opacity-50"
                onClick={handleAddToCart}
                disabled={isSoldOut}
              >
                {renderCartIcon()}
                {isSoldOut ? t("product.soldOut") : t("product.addToCart")}
              </Button>
              <Button
                size="lg"
                variant="outline"
                className={cn("border-border", wishlisted && "border-primary text-primary")}
                onClick={() => {
                  toggle(product.id)
                  wishlistFeedback.trigger()
                }}
                aria-pressed={wishlisted}
                aria-label={wishlisted ? t("product.removeWishlist") : t("product.addWishlist")}
              >
                {renderWishlistIcon()}
              </Button>
              <Button
                size="lg"
                variant="outline"
                className="border-border"
                onClick={() => void handleShare()}
                aria-label={t("product.share", { name: product.name })}
              >
                <Share2 className="h-4 w-4" />
              </Button>
            </div>

            <div className="mt-8 grid grid-cols-3 gap-4 border-t border-border pt-8">
              <div className="flex flex-col items-center gap-2 text-center">
                <Truck className="h-5 w-5 text-muted-foreground" />
                <span className="text-xs text-muted-foreground">{t("cart.shippingAtCheckout")}</span>
              </div>
              <div className="flex flex-col items-center gap-2 text-center">
                <RotateCcw className="h-5 w-5 text-muted-foreground" />
                <span className="text-xs text-muted-foreground">{t("product.easyReturns")}</span>
              </div>
              <div className="flex flex-col items-center gap-2 text-center">
                <Shield className="h-5 w-5 text-muted-foreground" />
                <span className="text-xs text-muted-foreground">{t("product.securePayment")}</span>
              </div>
            </div>

            <Accordion type="multiple" className="mt-8 border-t border-border">
              {product.details.map((detail) => (
                <AccordionItem key={detail.label} value={detail.label}>
                  <AccordionTrigger className="text-sm font-medium text-foreground">{detail.label}</AccordionTrigger>
                  <AccordionContent className="text-sm leading-relaxed text-muted-foreground">{detail.content}</AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
            <div
                className="prose prose-sm mt-4 text-sm max-w-none text-muted-foreground"
                dangerouslySetInnerHTML={{ __html: safeDescription }}
            />
          </div>
        </div>
      </div>

      <ProductReviews productId={product.id} productName={product.name} />

      {related.length > 0 && (
        <section className="bg-accent/10 py-20 lg:py-24">
          <div className="mx-auto max-w-7xl px-6 lg:px-8">
            <h2 className="font-serif text-3xl font-bold text-foreground mb-10">{t("product.youMayAlsoLike")}</h2>
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {related.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          </div>
        </section>
      )}
    </main>
  )
}
