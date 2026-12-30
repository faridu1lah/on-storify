"use client"

import { CheckCircle2, Truck } from "lucide-react"
import { useTranslations } from "next-intl"
import { useCartShipping } from "@/hooks/use-cart-shipping"
import { useFormatPrice } from "@/lib/store-settings-context"

export function DrawerShippingProgress({ subtotal }: { subtotal: number }) {
  const { freeShippingAt, shippingSubtotal, country } = useCartShipping(subtotal, true)
  return <FreeShippingProgress subtotal={shippingSubtotal} threshold={freeShippingAt} country={country} />
}

type Props = { subtotal: number; threshold: number | null; country?: string }

export function FreeShippingProgress({ subtotal, threshold, country }: Props) {
  const formatPrice = useFormatPrice()
  const t = useTranslations()
  if (threshold === null || !country) return null

  const target = Math.round(threshold * 100)
  const current = Math.round(subtotal * 100)
  const reached = current >= target
  const percent = reached ? 100 : Math.min(99, Math.floor(current * 100 / target))
  const message = reached ? t("cart.shippingUnlocked")
    : t("cart.shippingRemaining", { amount: formatPrice((target - current) / 100) })
  const Icon = reached ? CheckCircle2 : Truck

  return (
    <div className="mb-5 space-y-2">
      <div className="flex items-center gap-2 text-sm font-medium" aria-live="polite">
        <Icon aria-hidden className={reached ? "size-4 shrink-0 text-emerald-700" : "size-4 shrink-0 text-primary"} />
        <span>{message}</span>
        <span className="ml-auto text-xs text-muted-foreground">{country}</span>
      </div>
      <div role="progressbar" aria-label={t("product.freeShipping")} aria-valuenow={percent}
        aria-valuetext={message} className="h-2 overflow-hidden rounded-full bg-muted">
        <div className={`h-full rounded-full motion-safe:transition-all motion-safe:duration-300 ${reached ? "bg-emerald-600" : "bg-primary"}`}
          style={{ width: `${percent}%` }} />
      </div>
    </div>
  )
}
