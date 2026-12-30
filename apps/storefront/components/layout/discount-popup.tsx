"use client"
import { shopStorageKey } from "@/lib/browser-storage"


import { useEffect, useState } from "react"
import { usePathname } from "next/navigation"
import { Check, Mail, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { formatPrice } from "@/lib/money"
import { useStoreSettings } from "@/lib/store-settings-context"
import { useTranslations } from "next-intl"

type PopupDiscount = { id: string; code: string; type: "percent" | "fixed"; value: number; minTotal: number | null }
const DISMISSED_KEY = "discount-popup-dismissed"

export function DiscountPopup() {
  const pathname = usePathname()
  const t = useTranslations()
  const { currency, language } = useStoreSettings()
  const [discount, setDiscount] = useState<PopupDiscount | null>(null)
  const [open, setOpen] = useState(false)
  const [email, setEmail] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [subscribed, setSubscribed] = useState(false)

  useEffect(() => {
    if (/^\/(admin|account|login|register|checkout)(\/|$)/.test(pathname) || sessionStorage.getItem(shopStorageKey(DISMISSED_KEY))) return
    let cancelled = false
    const onScroll = async () => {
      if (window.scrollY < 80) return
      window.removeEventListener("scroll", onScroll)
      const response = await fetch("/api/discounts/popup", { cache: "no-store" }).catch(() => null)
      const data = response?.ok ? await response.json().catch(() => null) as { discount?: PopupDiscount | null } | null : null
      if (!cancelled && data?.discount) {
        setDiscount(data.discount)
        setOpen(true)
      }
    }
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => { cancelled = true; window.removeEventListener("scroll", onScroll) }
  }, [pathname])

  function close() {
    sessionStorage.setItem(shopStorageKey(DISMISSED_KEY), "1")
    setOpen(false)
  }

  if (!open || !discount) return null
  const offer = discount.type === "percent" ? `${discount.value}% ${t("discountPopup.off")}` : `${formatPrice(discount.value, currency, language)} ${t("discountPopup.off")}`

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/55 p-4" role="dialog" aria-modal="true" aria-labelledby="discount-popup-title" onMouseDown={(event) => event.target === event.currentTarget && close()}>
      <div className="relative w-full max-w-md overflow-hidden rounded-2xl bg-background p-7 text-center shadow-2xl sm:p-9">
        <button type="button" onClick={close} aria-label={t("discountPopup.close")} className="absolute right-4 top-4 rounded-full p-1.5 text-muted-foreground hover:bg-muted"><X className="h-5 w-5" /></button>
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.25em] text-primary">{t("discountPopup.gift")}</p>
        <h2 id="discount-popup-title" className="font-serif text-3xl font-bold">{subscribed ? t("discountPopup.successTitle") : `${t("discountPopup.get")} ${offer}`}</h2>
        {subscribed ? (
          <div className="mt-7">
            <div className="relative mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-primary/10 text-primary">
              <Mail className="h-9 w-9" />
              <span className="absolute -right-0.5 -top-0.5 flex h-7 w-7 items-center justify-center rounded-full bg-emerald-500 text-white ring-4 ring-background">
                <Check className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-5 text-sm text-muted-foreground">{t("discountPopup.sentTo")}</p>
            <p className="mt-1 font-semibold text-foreground">{email}</p>
            <p className="mt-4 text-xs leading-relaxed text-muted-foreground">{t("discountPopup.checkInbox")}</p>
            <Button type="button" className="mt-6 w-full" onClick={close}>{t("discountPopup.continueShopping")}</Button>
          </div>
        ) : (
          <>
            <p className="mt-3 text-sm text-muted-foreground">{t("discountPopup.instructions")}</p>
            {discount.minTotal ? <p className="mt-1 text-xs text-muted-foreground">{t("discountPopup.minimumOrder")} {formatPrice(discount.minTotal, currency, language)}</p> : null}
            <form className="mt-6 space-y-3" onSubmit={async (event) => {
              event.preventDefault(); setLoading(true); setError("")
              const response = await fetch("/api/newsletter", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, discountId: discount.id }) }).catch(() => null)
              setLoading(false)
              if (!response?.ok) { setError(t("discountPopup.error")); return }
              setSubscribed(true)
            }}>
              <Input type="email" required autoFocus placeholder={t("discountPopup.emailPlaceholder")} value={email} onChange={(event) => setEmail(event.target.value)} />
              <Button type="submit" disabled={loading} className="w-full">{loading ? t("discountPopup.subscribing") : `${t("discountPopup.unlock")} ${offer}`}</Button>
            </form>
            {error ? <p className="mt-3 text-sm text-destructive">{error}</p> : null}
            <p className="mt-4 text-[11px] text-muted-foreground">{t("discountPopup.disclaimer")}</p>
          </>
        )}
      </div>
    </div>
  )
}
