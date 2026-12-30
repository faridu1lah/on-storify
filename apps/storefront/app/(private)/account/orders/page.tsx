"use client"

import { useEffect, useState } from "react"
import Image from "next/image"
import Link from "next/link"
import { CheckCircle2, ChevronDown, ChevronUp, Clock, LoaderCircle, Package, Truck } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ReviewDialog } from "@/components/review-dialog"
import type { Order, ProductReview } from "@/lib/types"
import { useFormatPrice } from "@/lib/store-settings-context"
import { cn } from "@/lib/utils"
import { toast } from "sonner"
import { useFormatter, useTranslations } from "next-intl"

const statusConfig = {
  processing: { label: "Processing", icon: Clock, color: "bg-[#c9a96e] text-[#1a1210]" },
  shipped: { label: "Shipped", icon: Truck, color: "bg-[#1e3a5f] text-[#faf8f5]" },
  delivered: { label: "Delivered", icon: CheckCircle2, color: "bg-[#2d6a4f] text-[#faf8f5]" },
  cancelled: { label: "Cancelled", icon: Package, color: "bg-destructive text-destructive-foreground" },
}

const filters = ["all", "processing", "shipped", "delivered", "cancelled"] as const
const paymentStatusLabels = {
  pending: { label: "Payment Pending", color: "bg-secondary text-foreground" },
  paid: { label: "Paid", color: "bg-[#2d6a4f] text-[#faf8f5]" },
  failed: { label: "Payment Failed", color: "bg-destructive text-destructive-foreground" },
  canceled: { label: "Payment Canceled", color: "bg-destructive text-destructive-foreground" },
  expired: { label: "Payment Expired", color: "bg-destructive text-destructive-foreground" },
} as const

let ordersBootstrapPromise: Promise<Order[]> | null = null
let ordersBootstrapCache: Order[] | null = null

async function loadOrdersOnce() {
  if (ordersBootstrapCache) return ordersBootstrapCache
  if (ordersBootstrapPromise) return ordersBootstrapPromise

  ordersBootstrapPromise = (async () => {
    const response = await fetch("/api/account/orders", { cache: "no-store" }).catch(() => null)
    const data = (await response?.json().catch(() => null)) as { orders?: Order[] } | null
    const nextOrders = response?.ok && Array.isArray(data?.orders) ? data.orders : []
    ordersBootstrapCache = nextOrders
    ordersBootstrapPromise = null
    return nextOrders
  })()

  return ordersBootstrapPromise
}

export default function OrdersPage() {
  const t = useTranslations()
  const [orders, setOrders] = useState<Order[]>([])
  const [filter, setFilter] = useState<string>("all")
  const [expandedOrder, setExpandedOrder] = useState<string | null>(null)
  const [payingOrder, setPayingOrder] = useState<string | null>(null)
  const [reviews, setReviews] = useState<ProductReview[]>([])

  useEffect(() => {
    void (async () => {
      const [nextOrders, reviewResponse] = await Promise.all([loadOrdersOnce(), fetch("/api/account/reviews", { cache: "no-store" }).catch(() => null)])
      setOrders(nextOrders)
      if (nextOrders.length > 0) {
        const latestOrder = nextOrders.reduce((latest, order) =>
          new Date(order.date).getTime() > new Date(latest.date).getTime() ? order : latest
        )
        setExpandedOrder(latestOrder.id)
      }
      if (reviewResponse?.ok) setReviews(((await reviewResponse.json()) as { reviews?: ProductReview[] }).reviews ?? [])
    })()
  }, [])

  const filteredOrders = filter === "all" ? orders : orders.filter((o) => o.status === filter)

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h2 className="font-serif text-2xl font-bold text-foreground">{t("account.orderHistory")}</h2>
      </div>

      <div className="flex gap-2 mb-8 overflow-x-auto pb-1">
        {filters.map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={cn(
              "px-4 py-1.5 text-sm font-medium rounded-md capitalize transition-colors whitespace-nowrap",
              filter === f
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-secondary hover:text-foreground"
            )}
          >
            {f === "all" ? t("account.allOrders") : t(`order.${f}` as "order.processing")}
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-4">
        {filteredOrders.length === 0 ? (
          <div className="text-center py-16">
            <Package className="h-12 w-12 text-muted-foreground/30 mx-auto mb-4" />
            <p className="text-muted-foreground">{t("account.noOrders")}</p>
          </div>
        ) : (
          filteredOrders.map((order) => (
            <OrderCard
              key={order.id}
              order={order}
              isPaying={payingOrder === order.id}
              onPayNow={async () => {
                setPayingOrder(order.id)

                const response = await fetch("/api/account/orders/pay", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ orderNumber: order.id }),
                }).catch(() => null)

                const data = (await response?.json?.().catch(() => null)) as {
                  error?: string
                  redirectUrl?: string
                  redirectPath?: string
                } | null

                setPayingOrder(null)

                if (!response?.ok) {
                  toast.error(t("account.paymentRestartFailed"))
                  return
                }

                if (data?.redirectUrl) {
                  window.location.href = data.redirectUrl
                  return
                }

                if (data?.redirectPath) {
                  window.location.href = data.redirectPath
                }
              }}
              isExpanded={expandedOrder === order.id}
              reviews={reviews}
              onReviewSaved={async () => {
                const response = await fetch("/api/account/reviews", { cache: "no-store" })
                if (response.ok) setReviews(((await response.json()) as { reviews?: ProductReview[] }).reviews ?? [])
              }}
              onToggle={() => setExpandedOrder(expandedOrder === order.id ? null : order.id)}
            />
          ))
        )}
      </div>
    </div>
  )
}

function OrderCard({
  order,
  isPaying,
  onPayNow,
  isExpanded,
  onToggle,
  reviews,
  onReviewSaved,
}: {
  order: Order
  isPaying: boolean
  onPayNow: () => Promise<void>
  isExpanded: boolean
  onToggle: () => void
  reviews: ProductReview[]
  onReviewSaved: () => Promise<void>
}) {
  const formatPrice = useFormatPrice()
  const t = useTranslations()
  const format = useFormatter()
  const config = statusConfig[order.status]
  const StatusIcon = config.icon
  const canPayNow =
    order.paymentMethod === "mollie" &&
    (order.paymentStatus === "pending" || order.paymentStatus === "failed" || order.paymentStatus === "canceled" || order.paymentStatus === "expired")

  return (
    <div className="border border-border rounded-lg overflow-hidden">
      <button
        onClick={onToggle}
        className="w-full flex items-center justify-between p-4 lg:p-6 hover:bg-secondary/50 transition-colors text-left"
      >
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-6">
          <div>
            <p className="text-sm font-semibold text-foreground">{order.id}</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              {format.dateTime(new Date(order.date), {
                year: "numeric",
                month: "long",
                day: "numeric",
              })}
            </p>
          </div>
          <Badge className={cn("w-fit text-[10px] uppercase tracking-wider", config.color)}>
            <StatusIcon className="h-3 w-3 mr-1" />
            {t(`order.${order.status}` as "order.processing")}
          </Badge>
          <Badge className={cn("w-fit text-[10px] uppercase tracking-wider", paymentStatusLabels[order.paymentStatus].color)}>
            {t(`account.payment.${order.paymentStatus}` as "account.payment.pending")}
          </Badge>
        </div>
        <div className="flex items-center gap-4">
          <div className="text-right hidden sm:block">
            <p className="text-sm font-semibold text-foreground">{formatPrice(order.total)}</p>
            <p className="text-xs text-muted-foreground">
              {order.items.length} {order.items.length === 1 ? t("cart.item") : t("cart.items")}
            </p>
          </div>
          {isExpanded ? <ChevronUp className="h-4 w-4 text-muted-foreground" /> : <ChevronDown className="h-4 w-4 text-muted-foreground" />}
        </div>
      </button>

      {isExpanded && (
        <div className="border-t border-border p-4 lg:p-6 bg-secondary/30">
          <div className="flex items-center gap-2 mb-6 text-sm">
            {["processing", "shipped", "delivered"].map((step, i) => {
              const stepOrder = ["processing", "shipped", "delivered"]
              const currentIdx = stepOrder.indexOf(order.status)
              const isComplete = i <= currentIdx
              return (
                <div key={step} className="flex items-center gap-2">
                  {i > 0 && <div className={cn("h-px w-8 lg:w-16", isComplete ? "bg-primary" : "bg-border")} />}
                  <div
                    className={cn(
                      "flex items-center gap-1.5 capitalize text-xs font-medium",
                      isComplete ? "text-primary" : "text-muted-foreground"
                    )}
                  >
                    <div className={cn("h-2 w-2 rounded-full", isComplete ? "bg-primary" : "bg-border")} />
                    {t(`order.${step}` as "order.processing")}
                  </div>
                </div>
              )
            })}
          </div>

          <div className="flex flex-col gap-3">
            {order.items.map((item, i) => (
              <div key={`${item.productId ?? "deleted-product"}-${i}`} className="grid grid-cols-[56px_minmax(0,1fr)] items-center gap-4">
                {item.productSlug ? <Link href={`/shop/${item.productSlug}`} className="relative h-16 w-14 shrink-0 overflow-hidden rounded bg-card ring-primary/30 transition hover:ring-2" aria-label={item.name}><Image src={item.image} alt={item.name} fill className="object-cover" sizes="56px" /></Link> : <div className="relative h-16 w-14 shrink-0 overflow-hidden rounded bg-card"><Image src={item.image} alt={item.name} fill className="object-cover" sizes="56px" /></div>}
                <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    {item.productSlug ? <Link href={`/shop/${item.productSlug}`} className="text-sm font-medium text-foreground underline-offset-4 hover:text-primary hover:underline">{item.name}</Link> : <p className="text-sm font-medium text-foreground">{item.name}</p>}
                    <p className="text-xs text-muted-foreground">
                      {item.variantLabel ? `${item.variantLabel} x ` : ""}{item.quantity}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center justify-between gap-4 sm:justify-end">
                    <p className="text-sm font-medium text-foreground">{formatPrice(item.price * item.quantity)}</p>
                    {order.status === "delivered" && (order.paymentStatus === "paid" || order.paymentMethod === "cod") && item.productId ? (() => {
                      const existing = reviews.find((review) => review.productId === item.productId)
                      return <ReviewDialog orderItemId={item.id} productName={item.name} existingReview={existing ? { rating: existing.rating, title: existing.title, content: existing.content } : null} onSaved={onReviewSaved} />
                    })() : null}
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-6 pt-4 border-t border-border flex flex-col gap-2 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">{t("cart.subtotal")}</span>
              <span className="text-foreground">{formatPrice(order.subtotal)}</span>
            </div>
            {order.discountAmount > 0 ? (
              <div className="flex justify-between">
                <span className="text-muted-foreground">
                  {t("checkout.discount")}{order.discountCode ? ` (${order.discountCode})` : ""}
                </span>
                <span className="text-emerald-700">-{formatPrice(order.discountAmount)}</span>
              </div>
            ) : null}
            <div className="flex justify-between">
              <span className="text-muted-foreground">{t("cart.shipping")}</span>
              <span className="text-foreground">{formatPrice(order.shippingCost)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">{t("account.paymentLabel")}</span>
              <span className="text-foreground capitalize">{order.paymentMethod === "cod" ? t("checkout.cashOnDelivery") : "Mollie"} · {t(`account.payment.${order.paymentStatus}` as "account.payment.pending")}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">{t("checkout.shippingAddress")}</span>
              <span className="text-foreground text-right">{order.shippingAddress}</span>
            </div>
            {order.trackingNumber && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">{t("account.tracking")}</span>
                <a href={order.trackingNumber} target="_blank" rel="noreferrer" className="text-primary font-medium underline">{t("account.openTracking")}</a>
              </div>
            )}
            <div className="flex justify-between font-semibold">
              <span className="text-foreground">{t("cart.total")}</span>
              <span className="text-foreground">{formatPrice(order.total)}</span>
            </div>
          </div>

          {canPayNow ? (
            <div className="mt-5 flex justify-end">
              <Button onClick={() => void onPayNow()} disabled={isPaying}>
                {isPaying ? <LoaderCircle className="mr-2 h-4 w-4 animate-spin" /> : null}
                {order.paymentStatus === "pending" ? t("account.payNow") : t("account.retryPayment")}
              </Button>
            </div>
          ) : null}
        </div>
      )}
    </div>
  )
}
