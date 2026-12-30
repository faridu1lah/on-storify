import { useEffect, useState } from "react"
import { useTranslations } from "next-intl"

type Quote = { subtotal: number; freeShippingAt: number | null; cost: number; ruleName: string }

export function useShippingQuote(address: { country: string; state?: string } | null, subtotal: number,
  discount?: { code: string; lines: { collection: string; total: number }[] }) {
  const t = useTranslations()
  const [attempt, setAttempt] = useState(0)
  const body = address?.country && subtotal >= 0
    ? JSON.stringify({ country: address.country, state: address.state ?? "", subtotal, discount })
    : null
  const [result, setResult] = useState<{ body: string; attempt: number; quote?: Quote } | null>(null)

  useEffect(() => {
    if (!body) return
    const controller = new AbortController()
    const { signal } = controller
    async function request(key: string) {
      const response = await fetch("/api/account/shipping-quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: key,
        signal,
      }).catch(() => null)
      const data = response?.ok ? await response.json().catch(() => null) : null
      const cost = data?.shipping?.cost
      const quote = typeof cost === "number" && Number.isFinite(cost) && cost >= 0 ? data.shipping : undefined
      if (!signal.aborted) setResult({ body: key, attempt, quote })
    }
    void request(body)
    return () => controller.abort()
  }, [body, attempt])

  const current = result?.body === body && result.attempt === attempt ? result : null
  const shippingError = !!current && !current.quote
  return {
    shippingSubtotal: current?.quote?.subtotal ?? subtotal,
    freeShippingAt: current?.quote?.freeShippingAt ?? null,
    shippingLoading: !!body && !current,
    shippingCost: current?.quote?.cost ?? null,
    shippingLabel: shippingError ? t("cart.shippingUnavailable")
      : current?.quote?.cost === 0 ? t("product.freeShipping")
      : current?.quote?.ruleName || t("cart.shippingAtCheckout"),
    shippingError,
    retryShipping: () => setAttempt(value => value + 1),
  }
}
