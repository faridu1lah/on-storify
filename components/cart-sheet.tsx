"use client"

import { DrawerShippingProgress } from "@/components/free-shipping-progress"
import Image from "next/image"
import Link from "next/link"
import { Minus, Plus, Trash2, ShoppingBag } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { getStoreCartBehavior } from "@/lib/cart-behavior"
import { useCart } from "@/lib/cart-context"
import { useFormatPrice } from "@/lib/store-settings-context"
import { getProductPrice, getProductStock } from "@/lib/product-price"
import { useTranslations } from "next-intl"

interface CartSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function CartSheet({ open, onOpenChange }: CartSheetProps) {
  const formatPrice = useFormatPrice()
  const t = useTranslations()
  const { items, removeItem, updateQuantity, itemCount, total } = useCart()
  const cartBehavior = getStoreCartBehavior()
  const hasSoldOutItems = items.some((item) => getProductStock(item.product, item.variantId) <= 0)

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex w-full flex-col bg-background p-0 sm:w-[420px]">
        <SheetHeader className="border-b border-border px-5 py-5">
          <SheetTitle className="font-serif text-xl text-foreground">
            {t("cart.yourCart")} · {itemCount} {itemCount === 1 ? t("cart.item") : t("cart.items")}
          </SheetTitle>
        </SheetHeader>

        {items.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 px-5">
            <ShoppingBag className="h-12 w-12 text-muted-foreground/40" />
            <p className="text-muted-foreground">{t("cart.empty")}</p>
            <Button
              asChild
              variant="outline"
              className="border-foreground/20 text-sm font-medium uppercase tracking-widest hover:bg-foreground hover:text-background"
              onClick={() => onOpenChange(false)}
            >
              <Link href="/shop">{t("cart.continueShopping")}</Link>
            </Button>
          </div>
        ) : (
          <>
            <div className="flex-1 overflow-y-auto px-5 py-4">
              <div className="flex flex-col gap-3">
                {items.map((item) => (
                  <div
                    key={`${item.product.id}-${item.variantId ?? "default"}`}
                    className="flex gap-3 rounded-lg border border-border p-2.5"
                  >
                    <div className="relative h-24 w-20 shrink-0 overflow-hidden rounded-md bg-card">
                      <Image
                        src={item.product.images[0]}
                        alt={item.product.name}
                        fill
                        className="object-cover"
                        sizes="80px"
                      />
                    </div>
                    <div className="flex min-w-0 flex-1 flex-col">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h4 className="text-sm font-medium leading-tight break-words text-foreground">
                            {item.product.name}
                          </h4>
                          {item.variantLabel ? (
                            <p className="mt-0.5 text-xs text-muted-foreground">
                              {item.variantLabel}
                            </p>
                          ) : null}
                          {getProductStock(item.product, item.variantId) <= 0 && (
                            <p className="mt-1 text-xs font-medium uppercase tracking-wider text-destructive">
                              {t("cart.soldOut")}
                            </p>
                          )}
                        </div>
                        <button
                          onClick={() => removeItem(item.product.id, item.variantId ?? "", item.variantLabel)}
                          className="text-muted-foreground hover:text-destructive transition-colors"
                          aria-label={t("cart.removeItem")}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                      <div className="mt-3 flex items-center justify-between">
                        <div className="flex items-center rounded-md border border-border">
                          <button
                            onClick={() => updateQuantity(item.product.id, item.variantId ?? "", item.variantLabel, item.quantity - 1)}
                            className="h-7 w-7 flex items-center justify-center text-foreground hover:bg-secondary transition-colors"
                            aria-label={t("cart.decrease")}
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="h-7 w-8 flex items-center justify-center text-xs font-medium text-foreground border-x border-border">
                            {item.quantity}
                          </span>
                          <button
                            onClick={() => updateQuantity(item.product.id, item.variantId ?? "", item.variantLabel, item.quantity + 1)}
                            className="h-7 w-7 flex items-center justify-center text-foreground hover:bg-secondary transition-colors"
                            aria-label={t("cart.increase")}
                            disabled={getProductStock(item.product, item.variantId) <= item.quantity}
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                        <p className="text-sm font-semibold text-foreground">
                          {formatPrice(getProductPrice(item.product, item.variantId) * item.quantity)}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="border-t border-border px-5 py-4">
              {open && <DrawerShippingProgress subtotal={total} />}
              <div className="flex items-center justify-between mb-4">
                <span className="text-sm text-muted-foreground">{t("cart.subtotal")}</span>
                <span className="text-lg font-bold text-foreground">{formatPrice(total)}</span>
              </div>
              <p className="text-xs text-muted-foreground mb-4">
                {t("cart.shippingTaxes")}
              </p>
              {hasSoldOutItems && (
                <p className="mb-4 text-xs text-destructive">
                  {t("cart.removeSoldOut")}
                </p>
              )}
              <div className="flex flex-col gap-2">
                {hasSoldOutItems && cartBehavior === "drawer" ? (
                  <Button
                    size="lg"
                    className="w-full bg-primary text-primary-foreground text-sm font-medium uppercase tracking-widest"
                    disabled
                  >
                    {t("cart.goCheckout")}
                  </Button>
                ) : (
                  <Button
                    asChild
                    size="lg"
                    className="w-full bg-primary text-primary-foreground hover:bg-primary/90 text-sm font-medium uppercase tracking-widest"
                  >
                    <Link href={cartBehavior === "drawer" ? "/checkout" : "/cart"} onClick={() => onOpenChange(false)}>
                      {cartBehavior === "drawer" ? t("cart.goCheckout") : t("cart.viewCart")}
                    </Link>
                  </Button>
                )}
                <Button
                  size="lg"
                  variant="outline"
                  className="w-full border-foreground/20 text-sm font-medium uppercase tracking-widest hover:bg-foreground hover:text-background"
                  onClick={() => onOpenChange(false)}
                >
                  {t("cart.continueShopping")}
                </Button>
              </div>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}
