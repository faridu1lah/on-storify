import { shopStorageKey } from "@/lib/browser-storage"
import { discountKey } from "@/lib/checkout-cart"
import { useCart } from "@/lib/cart-context"
import { getProductPrice } from "@/lib/product-price"
import { useEffect, useState, useSyncExternalStore } from "react"
import { useSession } from "@/lib/session-context"
import { useShippingQuote } from "@/hooks/use-shipping-quote"

type Destination = { country: string; state?: string; isDefault?: boolean }

function detectCountryFromBrowser(allowedCountries: string[]) {
  if (typeof window === "undefined") return allowedCountries[0] ?? "BE"

  const normalizedAllowed = allowedCountries.map((code) => code.toUpperCase())
  const byLocale =
    navigator.languages
      ?.map((locale) => {
        const match = locale.match(/[-_]([A-Za-z]{2})$/)
        return match?.[1]?.toUpperCase() ?? ""
      })
      .find((code) => normalizedAllowed.includes(code)) ?? ""

  if (byLocale) return byLocale

  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ""
  if (tz.includes("Brussels") && normalizedAllowed.includes("BE")) return "BE"
  if (tz.includes("Amsterdam") && normalizedAllowed.includes("NL")) return "NL"

  return normalizedAllowed[0] ?? "BE"
}

function subscribeDiscount(notify: () => void) {
  window.addEventListener("checkout-discount", notify)
  window.addEventListener("storage", notify)
  return () => {
    window.removeEventListener("checkout-discount", notify)
    window.removeEventListener("storage", notify)
  }
}

export function useCartShipping(subtotal: number, active: boolean) {
  const { user, isAuthenticated, isLoaded } = useSession()
  const owner = isLoaded && active ? (user?.id ?? "guest") : null
  const [destination, setDestination] = useState<{ owner: string; address: Destination } | null>(null)
  useEffect(() => {
    if (!owner) return
    const controller = new AbortController()
    const { signal } = controller
    fetch(isAuthenticated ? "/api/account/addresses" : "/api/company", { cache: "no-store", signal })
      .then(response => response.ok ? response.json() : null)
      .then(data => {
        if (signal.aborted || !data) return
        const addresses: Destination[] = data.addresses ?? []
        const countries = data.settings?.deliveryCountries
        const address = isAuthenticated
          ? addresses.find(entry => entry.isDefault) ?? addresses[0]
          : countries?.length ? { country: detectCountryFromBrowser(countries) } : null
        setDestination(address ? { owner, address } : null)
      })
      .catch(() => { if (!signal.aborted) setDestination(null) })
    return () => controller.abort()
  }, [owner, isAuthenticated])

  const address = destination?.owner === owner ? destination.address : null
  const { items } = useCart()
  const code = useSyncExternalStore(subscribeDiscount, () => localStorage.getItem(shopStorageKey(discountKey)), () => null)
  const quote = useShippingQuote(address, subtotal, code ? {
    code,
    lines: items.map(item => ({
      collection: item.product.collectionSlug,
      total: getProductPrice(item.product, item.variantId) * item.quantity,
    })),
  } : undefined)
  return { ...quote, country: address?.country }
}
