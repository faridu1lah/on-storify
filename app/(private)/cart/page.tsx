"use client"
import { useCartShipping } from "@/hooks/use-cart-shipping"
import { FreeShippingProgress } from "@/components/free-shipping-progress"
import { useEffect, useState } from "react"
import Image from "next/image"
import Link from "next/link"
import { Minus, Plus, Trash2, ShoppingBag, ArrowLeft, Truck, Heart } from "lucide-react"
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav"
import { Button } from "@/components/ui/button"
import { ProductCard } from "@/components/product-card"
import { useCart } from "@/lib/cart-context"
import { useFormatPrice } from "@/lib/store-settings-context"
import { getProductPrice, getProductStock } from "@/lib/product-price"
import { useWishlist } from "@/lib/wishlist-context"
import { useTranslations } from "next-intl"
import type { Product } from "@/lib/types"

export default function CartPage() {
  const formatPrice = useFormatPrice()
  const t = useTranslations()
  const { items, removeItem, updateQuantity, total: subtotal } = useCart()
  const { toggle: toggleWishlist, isWishlisted } = useWishlist()
  const hasSoldOutItems = items.some((item) => getProductStock(item.product, item.variantId) <= 0)
  const { shippingCost, shippingLabel, shippingLoading, shippingError, retryShipping, shippingSubtotal, freeShippingAt, country } =
    useCartShipping(subtotal, items.length > 0)
  const [suggestedProducts, setSuggestedProducts] = useState<Product[]>([])
  const grandTotal = shippingCost === null ? null : shippingSubtotal + shippingCost

  useEffect(() => {
    void (async () => {
      const productsResponse = await fetch("/api/products?limit=8", { cache: "no-store" }).catch(() => null)
      if (productsResponse?.ok) {
        const productsData = (await productsResponse.json().catch(() => null)) as { suggestions?: Product[] } | null
        setSuggestedProducts(Array.isArray(productsData?.suggestions) ? productsData.suggestions : [])
      }
    })()
  }, [])

  return (
    <>
      <main className="pt-18">
        <div className="mx-auto max-w-7xl px-5 py-8 sm:px-6 lg:px-8 lg:py-10">
          <div className="mb-7 pb-5">
            <BreadcrumbNav items={[{ label: t("cart.home"), href: "/" }, { label: t("cart.cart") }]} />
            <div className="mt-4 flex items-center gap-3">
              <Link
                href="/shop"
                className="flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                aria-label={t("cart.continueShopping")}
              >
                <ArrowLeft className="h-5 w-5" />
              </Link>
              <h1 className="text-2xl font-semibold tracking-tight text-foreground">
                {t("cart.shoppingCart")}
              </h1>
            </div>
          </div>
          {items.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 gap-6">
              <ShoppingBag className="h-16 w-16 text-muted-foreground/30" />
              <div className="text-center">
                <h2 className="font-serif text-2xl font-bold text-foreground">
                  {t("cart.empty")}
                </h2>
                <p className="mt-2 text-muted-foreground">
                  {t("cart.emptyHelp")}
                </p>
              </div>
              <Button
                asChild
                size="lg"
                className="bg-primary text-primary-foreground hover:bg-primary/90 text-sm font-medium uppercase tracking-widest"
              >
                <Link href="/shop">{t("cart.continueShopping")}</Link>
              </Button>
            </div>
          ) : (
              <div>
                <div className="grid gap-7 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
                  {/* Cart items */}
                  <div className="flex-1">
                    <div className="flex flex-col gap-3">
                      {items.map((item) => (
                          <div
                              key={`${item.product.id}-${item.variantId ?? "default"}`}
                              className="flex gap-4 rounded-lg border border-border p-4 sm:gap-5"
                          >
                            <Link href={`/shop/${item.product.slug}`} className="relative h-28 w-24 shrink-0 overflow-hidden rounded-md bg-secondary sm:h-32 sm:w-28">
                              <Image
                                  src={item.product.images[0]}
                                  alt={item.product.name}
                                  fill
                                  className="object-cover"
                                  sizes="96px"
                              />
                            </Link>
                            <div className="min-w-0 flex flex-1 flex-col">
                              <div className="flex justify-between gap-4">
                                <div className="min-w-0">
                                  <Link href={`/shop/${item.product.slug}`}>
                                    <h3 className="text-base font-medium leading-tight text-foreground transition-colors break-words hover:text-primary">
                                      {item.product.name}
                                    </h3>
                                  </Link>
                                  {item.variantLabel ? (
                                    <p className="mt-1 text-sm text-muted-foreground">
                                      {item.variantLabel}
                                    </p>
                                  ) : null}
                                  {getProductStock(item.product, item.variantId) <= 0 && (
                                      <p className="mt-2 text-xs font-medium uppercase tracking-wider text-destructive">
                                        {t("cart.soldOut")}
                                      </p>
                                  )}
                                  {getProductStock(item.product, item.variantId) > 0 && getProductStock(item.product, item.variantId) < 5 ? (
                                    <p className="mt-2 rounded-sm bg-destructive/10 px-2 py-1 text-xs font-medium text-destructive">
                                      {t("cart.onlyLeft", { count: getProductStock(item.product, item.variantId) })}
                                    </p>
                                  ) : null}
                                </div>
                                <div className="flex shrink-0 items-center gap-2 self-start">
                                  <button
                                    type="button"
                                    onClick={() => toggleWishlist(item.product.id)}
                                    className="flex items-center gap-1.5 text-xs text-muted-foreground transition-colors hover:text-primary"
                                    aria-label={t("cart.save")}
                                  >
                                    <Heart className={`h-4 w-4 ${isWishlisted(item.product.id) ? "fill-primary text-primary" : ""}`} />
                                    <span className="hidden sm:inline">{t("cart.save")}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => removeItem(item.product.id, item.variantId ?? "", item.variantLabel)}
                                    className="flex h-7 w-7 items-center justify-center text-muted-foreground transition-colors hover:text-destructive"
                                    aria-label={t("cart.remove")}
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>
                              <div className="mt-auto flex items-end justify-between gap-3 pt-4">
                                <div className="flex items-baseline gap-2">
                                  <p className="text-base font-semibold text-foreground">
                                    {formatPrice(getProductPrice(item.product, item.variantId) * item.quantity)}
                                  </p>
                                  {item.quantity > 1 ? (
                                    <p className="text-xs text-muted-foreground">
                                      {formatPrice(getProductPrice(item.product, item.variantId))} {t("cart.each")}
                                    </p>
                                  ) : null}
                                </div>
                                <div className="flex items-center overflow-hidden rounded-md border border-border">
                                  <button
                                      onClick={() => updateQuantity(item.product.id, item.variantId ?? "", item.variantLabel, item.quantity - 1)}
                                      className="flex h-8 w-8 items-center justify-center text-foreground transition-colors hover:bg-secondary"
                                      aria-label={t("cart.decrease")}
                                  >
                                    <Minus className="h-3.5 w-3.5" />
                                  </button>
                                  <span className="flex h-8 w-9 items-center justify-center border-x border-border text-sm font-medium text-foreground">
                              {item.quantity}
                            </span>
                                  <button
                                      onClick={() => updateQuantity(item.product.id, item.variantId ?? "", item.variantLabel, item.quantity + 1)}
                                      className="flex h-8 w-8 items-center justify-center text-foreground transition-colors hover:bg-secondary disabled:opacity-40"
                                      aria-label={t("cart.increase")}
                                      disabled={getProductStock(item.product, item.variantId) <= item.quantity}
                                  >
                                    <Plus className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>
                            </div>
                          </div>
                      ))}
                    </div>
                  </div>

                  {/* Order summary */}
                  <div className="shrink-0">
                    <div className="sticky top-24 rounded-lg border border-border bg-background p-5 shadow-sm sm:p-6">
                      <h2 className="text-lg font-semibold text-foreground">
                        {t("cart.orderSummary")}
                      </h2>
                      <p className="mb-6 mt-1 text-sm text-muted-foreground">
                        {items.reduce((sum, item) => sum + item.quantity, 0)} {t("cart.items")}
                      </p>

                      <FreeShippingProgress subtotal={shippingSubtotal} threshold={freeShippingAt} country={country} />
                      <div className="flex flex-col gap-3 text-sm">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">{t("cart.subtotal")}</span>
                      <span className="font-medium text-foreground">{formatPrice(subtotal)}</span>
                    </div>
                    {subtotal - shippingSubtotal > 0.005 && (
                      <div className="flex justify-between text-emerald-700">
                        <span>{t("checkout.discount")}</span>
                        <span>−{formatPrice(subtotal - shippingSubtotal)}</span>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">{t("cart.shipping")}</span>
                      <span className="font-medium text-foreground">
                        {shippingLoading ? "..." : shippingCost === null ? "—" : formatPrice(shippingCost)}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground flex items-center gap-1">
                      <Truck className="h-3.5 w-3.5" />
                      {shippingLabel}
                      {shippingError && <button type="button" className="underline" onClick={retryShipping}>{t("cart.retryShipping")}</button>}
                      {country && freeShippingAt === null ? ` • ${country}` : ""}
                    </p>
                    <div className="border-t border-border pt-3 mt-2">
                      <div className="flex justify-between">
                        <span className="font-medium text-foreground">{t("cart.total")}</span>
                            <span className="text-lg font-bold text-foreground">{grandTotal === null ? "—" : formatPrice(grandTotal)}</span>
                          </div>
                        </div>
                      </div>
                      {hasSoldOutItems && (
                          <p className="mt-4 text-sm text-destructive">
                            {t("cart.removeSoldOut")}
                          </p>
                      )}

                      {hasSoldOutItems ? (
                          <Button
                              size="lg"
                              className="mt-6 w-full bg-primary text-sm font-medium text-primary-foreground"
                              disabled
                          >
                            {t("cart.proceedCheckout")}
                          </Button>
                      ) : (
                          <Button
                              size="lg"
                              className="mt-6 w-full bg-primary text-sm font-medium text-primary-foreground hover:bg-primary/90"
                              asChild
                          >
                            <Link href="/checkout">
                              {t("cart.proceedCheckout")}
                            </Link>
                          </Button>
                      )}
                    </div>
                  </div>


                </div>
                <div className="mt-5 lg:hidden">
                  <Button asChild variant="ghost" className="text-sm text-muted-foreground hover:text-foreground">
                    <Link href="/shop">
                      <ArrowLeft className="h-4 w-4 mr-2" />
                      {t("cart.continueShopping")}
                    </Link>
                  </Button>
                </div>
                {suggestedProducts.some((product) => !items.some((item) => item.product.id === product.id)) ? (
                  <section className="mt-12 pt-8">
                    <h2 className="mb-6 text-xl font-semibold text-foreground">{t("cart.youMayAlsoLike")}</h2>
                    <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4">
                      {suggestedProducts
                        .filter((product) => !items.some((item) => item.product.id === product.id))
                        .slice(0, 4)
                        .map((product) => (
                          <ProductCard key={product.id} product={product} />
                        ))}
                    </div>
                  </section>
                ) : null}
              </div>

          )}
        </div>
      </main>
    </>
  )
}
