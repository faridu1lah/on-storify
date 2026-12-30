"use client"
import { shopStorageKey } from "@/lib/browser-storage"


import { discountKey, storeDiscount } from "@/lib/checkout-cart"
import { FreeShippingProgress } from "@/components/free-shipping-progress"
import { useShippingQuote } from "@/hooks/use-shipping-quote"
import { useHydrated } from "@/hooks/use-hydrated"
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react"
import Image from "next/image"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { ArrowLeft, Banknote, Check, CreditCard, MapPin, Truck } from "lucide-react"
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav"
import { AddressAutocomplete, type AddressSuggestion } from "@/components/address-autocomplete"
import { MollieMethodBadges } from "@/components/mollie-method-badges"
import { Button } from "@/components/ui/button"
import { useCart } from "@/lib/cart-context"
import { useFormatPrice } from "@/lib/store-settings-context"
import { getProductPrice } from "@/lib/product-price"
import { useSession } from "@/lib/session-context"
import { toast } from "sonner"
import { useTranslations } from "next-intl"

type Address = {
  id: string
  label: string
  name: string
  street: string
  city: string
  state: string
  zip: string
  country: string
  phone: string
  isDefault: boolean
}

type PaymentMethod = "cod" | "mollie"


const CHECKOUT_COUNTRY_LABELS: Record<string, string> = {
  BE: "Belgium",
  NL: "Netherlands",
}

function detectCountryFromBrowser(allowedCountries: string[]): string {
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

function CheckoutPageContent() {
  const formatPrice = useFormatPrice()
  const t = useTranslations()
  const countryLabel = (code: string) => code === "BE" ? t("checkout.belgium") : code === "NL" ? t("checkout.netherlands") : CHECKOUT_COUNTRY_LABELS[code] ?? code
  const router = useRouter()
  const searchParams = useSearchParams()
  const { items, total: subtotal, completePurchase } = useCart()
  const { isAuthenticated, isLoaded } = useSession()
  const [addresses, setAddresses] = useState<Address[]>([])
  const [deliveryCountries, setDeliveryCountries] = useState<string[]>(["BE", "NL"])
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([])
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState<PaymentMethod>("cod")
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(null)
  const [addressDialogOpen, setAddressDialogOpen] = useState(false)
  const [addressForm, setAddressForm] = useState({
    label: "",
    name: "",
    street: "",
    city: "",
    state: "",
    zip: "",
    country: "BE",
    phone: "",
    isDefault: false,
  })
  const [placingOrder, setPlacingOrder] = useState(false)
  const [guestForm, setGuestForm] = useState({
    email: "",
    name: "",
    phone: "",
    street: "",
    city: "",
    state: "",
    zip: "",
    country: "BE",
  })

  const hydrated = useHydrated()
  const [editedCode, setPromoCode] = useState<string | null>(null)
  const initialCode = searchParams.get("discount")?.trim() || (hydrated ? localStorage.getItem(shopStorageKey(discountKey))?.trim() : "")
  const promoCode = editedCode ?? initialCode?.toUpperCase() ?? ""
  const [applyingDiscount, setApplyingDiscount] = useState(false)
  const [discountMessage, setDiscountMessage] = useState("")
  const [appliedDiscount, setAppliedDiscount] = useState<{ code: string; discountAmount: number } | null>(null)
  const discountRequest = useRef<AbortController | null>(null)
  const [lastSubtotal, setLastSubtotal] = useState(subtotal)
  if (lastSubtotal !== subtotal) {
    setLastSubtotal(subtotal)
    if (appliedDiscount) {
      setAppliedDiscount(null)
      setDiscountMessage(t("checkout.cartChanged"))
    }
  }

  const discountedSubtotal = useMemo(
    () => (appliedDiscount ? Math.max(0, subtotal - appliedDiscount.discountAmount) : subtotal),
    [subtotal, appliedDiscount]
  )
  const shippingAddress = isAuthenticated
    ? addresses.find(address => address.id === selectedAddressId) ?? null
    : guestForm
  const { shippingCost, shippingLabel, shippingLoading, shippingError, retryShipping, freeShippingAt } = useShippingQuote(isLoaded ? shippingAddress : null, discountedSubtotal)
  const grandTotal = shippingCost === null ? null : discountedSubtotal + shippingCost
  const showPaymentMethodSelector = paymentMethods.length > 1
  const applyGuestSuggestion = (suggestion: AddressSuggestion) => setGuestForm((prev) => ({
    ...prev,
    street: suggestion.street,
    city: suggestion.city,
    state: suggestion.state,
    zip: suggestion.zip,
    country: suggestion.country,
  }))
  const applySavedSuggestion = (suggestion: AddressSuggestion) => setAddressForm((prev) => ({
    ...prev,
    street: suggestion.street,
    city: suggestion.city,
    state: suggestion.state,
    zip: suggestion.zip,
    country: suggestion.country,
  }))

  const checkoutButtonLabel =
    selectedPaymentMethod === "cod"
      ? showPaymentMethodSelector
        ? t("checkout.placeOrderCod")
        : t("checkout.placeOrder")
      : showPaymentMethodSelector
        ? t("checkout.continueMollie")
        : t("checkout.makePayment")

  const loadAddresses = useCallback(async (signal?: AbortSignal) => {
    if (!isAuthenticated) {
      setAddresses([])
      return []
    }

    const response = await fetch("/api/account/addresses", { cache: "no-store", signal }).catch(() => null)
    if (signal?.aborted) return []
    if (!response?.ok) {
      setAddresses([])
      return []
    }
    const data = (await response.json().catch(() => null)) as { addresses?: Address[] } | null
    const list = Array.isArray(data?.addresses) ? data.addresses : []
    if (signal?.aborted) return []
    setAddresses(list)
    return list
  }, [isAuthenticated])

  useEffect(() => {
    if (!isLoaded) return

    const controller = new AbortController()
    void (async () => {
      if (!isAuthenticated) {
        setAddresses([])
        setSelectedAddressId(null)
        return
      }

      const list = await loadAddresses(controller.signal)
      if (list.length > 0) {
        const preferred = list.find((a) => a.isDefault) ?? list[0] ?? null
        setSelectedAddressId(preferred?.id ?? null)
      }
    })()
    return () => controller.abort()
  }, [isAuthenticated, isLoaded, loadAddresses])

  useEffect(() => {
    void (async () => {
      const response = await fetch("/api/company", { cache: "no-store" }).catch(() => null)
      if (!response?.ok) return
      const data = (await response.json().catch(() => null)) as {
        settings?: { deliveryCountries?: string[]; paymentMethods?: PaymentMethod[] }
      } | null
      const methods = Array.isArray(data?.settings?.paymentMethods)
        ? data.settings.paymentMethods.filter((value): value is PaymentMethod => value === "cod" || value === "mollie")
        : []
      const countries = Array.isArray(data?.settings?.deliveryCountries)
        ? data!.settings!.deliveryCountries.filter((code) => typeof code === "string" && code.trim().length > 0)
        : []
      setPaymentMethods(methods)
      if (methods.length > 0) {
        setSelectedPaymentMethod((current) => (methods.includes(current) ? current : methods[0]))
      }
      if (countries.length === 0) return
      setDeliveryCountries(countries)
      const preferredCountry = detectCountryFromBrowser(countries)
      setGuestForm((prev) => ({ ...prev, country: preferredCountry }))
      setAddressForm((prev) => ({ ...prev, country: preferredCountry }))
    })()
  }, [])

  const applyDiscount = useCallback(async (code: string, silent = false) => {
    discountRequest.current?.abort()
    const controller = new AbortController()
    discountRequest.current = controller
    setApplyingDiscount(true)
    if (!silent) setDiscountMessage("")
    const response = await fetch("/api/discounts/preview", {
      method: "POST",
      signal: controller.signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, subtotal, items: items.map((item) => ({
        collectionSlug: item.product.collectionSlug,
        lineTotal: getProductPrice(item.product, item.variantId) * item.quantity,
      })) }),
    }).catch(() => null)
    const data = response?.ok ? await response.json().catch(() => null) : null
    if (discountRequest.current === controller) setApplyingDiscount(false)
    if (controller.signal.aborted) return false
    if (!data?.discount) {
      setAppliedDiscount(null)
      if (!silent) setDiscountMessage(t("checkout.invalidDiscount"))
      if (response?.status === 400) storeDiscount()
      return false
    }

    setPromoCode(data.discount.code)
    setAppliedDiscount({ code: data.discount.code, discountAmount: data.discount.discountAmount })
    setDiscountMessage(`${t("checkout.discount")} ${data.discount.code} ${t("checkout.applied")}`)
    if (typeof window !== "undefined") {
      storeDiscount(data.discount.code)
      const url = new URL(window.location.href)
      url.searchParams.set("discount", data.discount.code)
      window.history.replaceState({}, "", url.toString())
    }
    return true
  }, [items, subtotal, t])

  useEffect(() => {
    const code = promoCode.trim().toUpperCase()
    if (!code || subtotal <= 0 || appliedDiscount) return
    const timer = window.setTimeout(() => {
      if (!discountRequest.current || discountRequest.current.signal.aborted) void applyDiscount(code, true)
    }, 350)
    return () => {
      window.clearTimeout(timer)
      discountRequest.current?.abort()
    }
  }, [promoCode, subtotal, appliedDiscount, applyDiscount])

  async function handleApplyDiscount() {
    const code = promoCode.trim().toUpperCase()
    if (!code) {
      setDiscountMessage(t("checkout.enterDiscount"))
      return
    }

    await applyDiscount(code, false)
  }

  const submitting = useRef(false)
  async function handlePlaceOrder() {
    if (submitting.current || shippingCost === null || applyingDiscount) return
    if (isAuthenticated && !selectedAddressId) {
      toast.error(t("checkout.selectAddress"))
      return
    }

    const basket = items.map(item => [item.product.id, item.variantId, item.quantity].join(":")).sort().join("|")
    const storageKey = "checkout-key:" + basket
    const checkoutKey = sessionStorage.getItem(shopStorageKey(storageKey)) || crypto.randomUUID()
    sessionStorage.setItem(shopStorageKey(storageKey), checkoutKey)
    submitting.current = true
    setPlacingOrder(true)
    const response = await fetch("/api/account/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        checkoutKey,
        expectedShippingCost: shippingCost,
        addressId: isAuthenticated ? selectedAddressId : undefined,
        discountCode: appliedDiscount?.code || undefined,
        paymentMethod: selectedPaymentMethod,
        ...(!isAuthenticated ? guestForm : {}),
        items: items.map(item => ({
          productId: item.product.id, variantId: item.variantId, quantity: item.quantity,
        })),
      }),
    }).catch(() => null)

    const data = (await response?.json?.().catch(() => null)) as {
      error?: string
      orderNumber?: string
      accountPendingActivation?: boolean
      setupLink?: string
      redirectUrl?: string
      redirectPath?: string
    } | null

    if (!response?.ok || !data?.orderNumber) {
      submitting.current = false
      setPlacingOrder(false)
      if (data?.error === "Duplicate checkout") {
        sessionStorage.removeItem(shopStorageKey(storageKey))
        toast.info(t("cart.duplicateCheckout"))
        return
      }
      if (response?.status === 409) {
        retryShipping()
        toast.error(t("cart.shippingChanged"))
        return
      }
      toast.error(t("checkout.failed"))
      return
    }

    sessionStorage.removeItem(shopStorageKey(storageKey))
    completePurchase(items)
    storeDiscount()
    if (data?.redirectUrl) {
      window.location.href = data.redirectUrl
      return
    }

    if (data?.redirectPath) {
      router.push(data.redirectPath)
      return
    }

    toast.success(`${t("checkout.orderPlaced")}: ${data?.orderNumber ?? ""}`)
    if (data?.accountPendingActivation) {
      toast.success(t("checkout.activationSent"))
    }

    const confirmationParams = new URLSearchParams()
    if (data?.orderNumber) confirmationParams.set("order", data.orderNumber)
    confirmationParams.set("guest", isAuthenticated ? "0" : "1")
    if (data?.accountPendingActivation) confirmationParams.set("pendingActivation", "1")
    if (!isAuthenticated && guestForm.email.trim()) confirmationParams.set("email", guestForm.email.trim())
    if (data?.setupLink) confirmationParams.set("setupLink", data.setupLink)

    router.push(`/checkout/confirmation?${confirmationParams.toString()}`)
  }

  async function handleSaveAddress(e: React.FormEvent) {
    e.preventDefault()
    const response = await fetch("/api/account/addresses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(addressForm),
    }).catch(() => null)

    if (!response?.ok) {
      const data = (await response?.json?.().catch(() => null)) as { error?: string } | null
      toast.error(t("checkout.addressSaveFailed"))
      return
    }

    toast.success(t("checkout.addressAdded"))
    const updated = await loadAddresses()
    const preferred = updated.find((a) => a.isDefault) ?? updated[0] ?? null
    setSelectedAddressId(preferred?.id ?? null)
    setAddressDialogOpen(false)
    setAddressForm({
      label: "",
      name: "",
      street: "",
      city: "",
      state: "",
      zip: "",
      country: deliveryCountries[0] ?? "BE",
      phone: "",
      isDefault: false,
    })
  }

  return (
    <>
      <main className="pt-18">
        <div className="mx-auto max-w-7xl px-5 py-8 sm:px-6 lg:px-8 lg:py-10">
          <div className="mb-7 pb-5">
            <BreadcrumbNav items={[{ label: t("cart.home"), href: "/" }, { label: t("cart.cart"), href: "/cart" }, { label: t("checkout.checkout") }]} />
            <div className="mt-4 flex items-center gap-3">
              <Link
                href="/cart"
                className="flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                aria-label={t("checkout.backToCart")}
              >
                <ArrowLeft className="h-5 w-5" />
              </Link>
              <h1 className="text-2xl font-semibold tracking-tight text-foreground">{t("checkout.checkout")}</h1>
            </div>
          </div>
          {items.length === 0 ? (
            <div className="rounded-xl border border-border p-8 text-center">
              <p className="text-muted-foreground">{t("cart.empty")}</p>
              <Button asChild className="mt-4">
                <Link href="/shop">{t("cart.continueShopping")}</Link>
              </Button>
            </div>
          ) : (
            <div className="grid min-w-0 gap-7 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
              <section className="space-y-6">
                <div className="min-w-0">
                  <h2 className="mb-4 text-lg font-semibold">{t("checkout.products")}</h2>
                  <div className="space-y-3">
                    {items.map((item) => (
                      <div key={`${item.product.id}-${item.variantId ?? "default"}`} className="flex min-w-0 items-center gap-3 rounded-lg border border-border p-3">
                        <div className="relative h-16 w-14 shrink-0 overflow-hidden rounded-md bg-secondary sm:h-20 sm:w-16">
                          <Image src={item.product.images[0]} alt={item.product.name} fill className="object-cover" sizes="64px" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium leading-tight text-foreground break-words">
                            {item.product.name}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {item.variantLabel ? `${item.variantLabel} • ` : ""}{t("checkout.qty")} {item.quantity}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="text-base font-semibold text-foreground">{formatPrice(getProductPrice(item.product, item.variantId) * item.quantity)}</p>
                          {item.quantity > 1 ? (
                            <p className="mt-1 text-xs text-muted-foreground">
                              {formatPrice(getProductPrice(item.product, item.variantId))} {t("cart.each")}
                            </p>
                          ) : null}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="min-w-0">
                  <div className="mb-3 flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <h2 className="text-lg font-semibold">{t("checkout.shippingAddress")}</h2>
                    {isAuthenticated ? (
                      <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:items-center">
                        <Button asChild variant="outline" size="sm">
                          <Link href="/account/addresses">{t("checkout.manage")}</Link>
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => setAddressDialogOpen((prev) => !prev)}>
                          <MapPin className="mr-1 h-3.5 w-3.5" /> {addressDialogOpen ? t("checkout.close") : t("checkout.add")}
                        </Button>
                      </div>
                    ) : null}
                  </div>

                  {isAuthenticated === false ? (
                    <div className="space-y-3">
                      <input className="h-10 w-full rounded-md border border-border px-3 text-sm" placeholder={t("checkout.email")} type="email" value={guestForm.email} onChange={(e) => setGuestForm((prev) => ({ ...prev, email: e.target.value }))} required />
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <input className="h-10 w-full rounded-md border border-border px-3 text-sm" placeholder={t("checkout.fullName")} value={guestForm.name} onChange={(e) => setGuestForm((prev) => ({ ...prev, name: e.target.value }))} required />
                        <input className="h-10 w-full rounded-md border border-border px-3 text-sm" placeholder={t("checkout.phone")} value={guestForm.phone} onChange={(e) => setGuestForm((prev) => ({ ...prev, phone: e.target.value }))} required />
                      </div>
                      <AddressAutocomplete countries={deliveryCountries} onSelect={applyGuestSuggestion} />
                      <input className="h-10 w-full rounded-md border border-border px-3 text-sm" placeholder={t("checkout.street")} value={guestForm.street} onChange={(e) => setGuestForm((prev) => ({ ...prev, street: e.target.value }))} required />
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <input className="h-10 w-full rounded-md border border-border px-3 text-sm" placeholder={t("checkout.city")} value={guestForm.city} onChange={(e) => setGuestForm((prev) => ({ ...prev, city: e.target.value }))} required />
                        <input className="h-10 w-full rounded-md border border-border px-3 text-sm" placeholder={t("checkout.state")} value={guestForm.state} onChange={(e) => setGuestForm((prev) => ({ ...prev, state: e.target.value }))} />
                        <input className="h-10 w-full rounded-md border border-border px-3 text-sm" placeholder={t("checkout.zip")} value={guestForm.zip} onChange={(e) => setGuestForm((prev) => ({ ...prev, zip: e.target.value }))} required />
                      </div>
                      <select
                        className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
                        value={guestForm.country}
                        onChange={(e) => setGuestForm((prev) => ({ ...prev, country: e.target.value }))}
                        required
                      >
                        {deliveryCountries.map((code) => (
                          <option key={code} value={code}>
                            {countryLabel(code)}
                          </option>
                        ))}
                      </select>
                      <p className="text-xs text-muted-foreground">{t("checkout.guestAccountHelp")}</p>
                    </div>
                  ) : !isLoaded ? (
                    <p className="text-sm text-muted-foreground">{t("checkout.loadingAddress")}</p>
                  ) : addresses.length === 0 ? (
                    <p className="text-sm text-muted-foreground">{t("checkout.noAddress")}</p>
                  ) : (
                    <div className="space-y-2">
                      {addresses.map((address) => (
                        <label
                          key={address.id}
                          className={`relative flex min-w-0 cursor-pointer items-start gap-3 overflow-hidden rounded-md border p-3 pr-10 transition-colors ${
                            selectedAddressId === address.id
                              ? "border-border after:absolute after:inset-x-0 after:bottom-0 after:h-1 after:bg-primary"
                              : "border-border hover:border-primary/30"
                          }`}
                        >
                          <input
                            type="radio"
                            name="shipping-address"
                            checked={selectedAddressId === address.id}
                            onChange={() => setSelectedAddressId(address.id)}
                            className="sr-only"
                          />
                          <div className="min-w-0 text-sm">
                            <p className="font-medium text-foreground">{address.label} • {address.name}</p>
                            <p className="break-words text-muted-foreground">
                              {[address.street, address.city, [address.state, address.zip].filter(Boolean).join(" "), countryLabel(address.country)].filter(Boolean).join(", ")}
                            </p>
                            <p className="text-muted-foreground">{address.phone}</p>
                          </div>
                          {selectedAddressId === address.id ? (
                            <Check className="absolute right-3 top-1/2 h-5 w-5 -translate-y-1/2 text-primary" />
                          ) : null}
                        </label>
                      ))}
                    </div>
                  )}

                  {isAuthenticated && addressDialogOpen ? (
                    <form onSubmit={handleSaveAddress} className="mt-4 space-y-3 rounded-md border border-border p-3">
                      <p className="text-sm font-medium text-foreground">{t("checkout.addDeliveryAddress")}</p>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <input className="h-10 w-full rounded-md border border-border px-3 text-sm" placeholder={t("checkout.label")} value={addressForm.label} onChange={(e) => setAddressForm((prev) => ({ ...prev, label: e.target.value }))} required />
                        <input className="h-10 w-full rounded-md border border-border px-3 text-sm" placeholder={t("checkout.fullName")} value={addressForm.name} onChange={(e) => setAddressForm((prev) => ({ ...prev, name: e.target.value }))} required />
                      </div>
                      <AddressAutocomplete countries={deliveryCountries} onSelect={applySavedSuggestion} />
                      <input className="h-10 w-full rounded-md border border-border px-3 text-sm" placeholder={t("checkout.street")} value={addressForm.street} onChange={(e) => setAddressForm((prev) => ({ ...prev, street: e.target.value }))} required />
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <input className="h-10 w-full rounded-md border border-border px-3 text-sm" placeholder={t("checkout.city")} value={addressForm.city} onChange={(e) => setAddressForm((prev) => ({ ...prev, city: e.target.value }))} required />
                        <input className="h-10 w-full rounded-md border border-border px-3 text-sm" placeholder={t("checkout.state")} value={addressForm.state} onChange={(e) => setAddressForm((prev) => ({ ...prev, state: e.target.value }))} />
                        <input className="h-10 w-full rounded-md border border-border px-3 text-sm" placeholder={t("checkout.zip")} value={addressForm.zip} onChange={(e) => setAddressForm((prev) => ({ ...prev, zip: e.target.value }))} required />
                      </div>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <select
                          className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
                          value={addressForm.country}
                          onChange={(e) => setAddressForm((prev) => ({ ...prev, country: e.target.value }))}
                          required
                        >
                          {deliveryCountries.map((code) => (
                            <option key={code} value={code}>
                              {countryLabel(code)}
                            </option>
                          ))}
                        </select>
                        <input className="h-10 w-full rounded-md border border-border px-3 text-sm" placeholder={t("checkout.phone")} value={addressForm.phone} onChange={(e) => setAddressForm((prev) => ({ ...prev, phone: e.target.value }))} required />
                      </div>
                      <label className="flex items-center gap-2 text-sm text-muted-foreground">
                        <input type="checkbox" checked={addressForm.isDefault} onChange={(e) => setAddressForm((prev) => ({ ...prev, isDefault: e.target.checked }))} />
                        {t("checkout.setDefault")}
                      </label>
                      <div className="flex justify-end gap-2">
                        <Button type="button" variant="outline" onClick={() => setAddressDialogOpen(false)}>{t("checkout.cancel")}</Button>
                        <Button type="submit">{t("checkout.saveAddress")}</Button>
                      </div>
                    </form>
                  ) : null}
                </div>

                {showPaymentMethodSelector ? (
                  <div>
                    <h2 className="mb-3 text-lg font-semibold">{t("checkout.paymentMethod")}</h2>
                    <div className="space-y-3">
                      {paymentMethods.map((method) => (
                        <label
                          key={method}
                          className={`relative flex cursor-pointer items-center gap-3 overflow-hidden rounded-md border p-3 pr-10 transition-colors ${
                            selectedPaymentMethod === method
                              ? "border-border after:absolute after:inset-x-0 after:bottom-0 after:h-1 after:bg-primary"
                              : "border-border hover:border-primary/30"
                          }`}
                        >
                          <input
                            type="radio"
                            name="payment-method"
                            checked={selectedPaymentMethod === method}
                            onChange={() => setSelectedPaymentMethod(method)}
                            className="sr-only"
                          />
                          {method === "cod" ? (
                            <Banknote className="h-7 w-7 shrink-0 text-primary" />
                          ) : (
                            <CreditCard className="h-7 w-7 shrink-0 text-primary" />
                          )}
                          <div>
                            <p className="text-sm font-medium text-foreground">
                              {method === "cod" ? t("checkout.cashOnDelivery") : "Mollie"}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {method === "cod"
                                ? t("checkout.payOnDelivery")
                                : t("checkout.payMollie")}
                            </p>
                          </div>
                          {selectedPaymentMethod === method ? (
                            <Check className="absolute right-3 top-1/2 h-5 w-5 -translate-y-1/2 text-primary" />
                          ) : null}
                        </label>
                      ))}
                    </div>
                  </div>
                ) : null}

              </section>

              <aside className="sticky top-24 min-w-0 rounded-lg border border-border bg-background p-5 shadow-sm sm:p-6">
                <h2 className="mb-4 text-lg font-semibold">{t("cart.orderSummary")}</h2>
                {!applyingDiscount && (
                  <FreeShippingProgress subtotal={discountedSubtotal} threshold={freeShippingAt} country={shippingAddress?.country} />
                )}
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between"><span className="text-muted-foreground">{t("cart.subtotal")}</span><span>{formatPrice(subtotal)}</span></div>
                  {appliedDiscount ? (
                    <div className="flex justify-between"><span className="text-muted-foreground">{t("checkout.discount")} ({appliedDiscount.code})</span><span className="text-emerald-700">-{formatPrice(appliedDiscount.discountAmount)}</span></div>
                  ) : null}
                  <div className="flex justify-between"><span className="text-muted-foreground">{t("cart.shipping")}</span><span>{shippingLoading ? "..." : shippingCost === null ? "—" : formatPrice(shippingCost)}</span></div>
                  <p className="text-xs text-muted-foreground flex items-center gap-1"><Truck className="h-3.5 w-3.5" />{shippingLabel}
                      {shippingError && <button type="button" className="underline" onClick={retryShipping}>{t("cart.retryShipping")}</button>}</p>
                  <div className="mt-2 border-t border-border pt-3 flex justify-between">
                    <span className="font-medium">{t("cart.total")}</span>
                    <span className="text-xl font-bold">{grandTotal === null ? "—" : formatPrice(grandTotal)}</span>
                  </div>
                </div>

                <div className="mt-5">
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                    <input
                      type="text"
                      placeholder={t("checkout.promoCode")}
                      value={promoCode}
                      onChange={(e) => {
                        discountRequest.current?.abort()
                        setApplyingDiscount(false)
                        setAppliedDiscount(null)
                        setDiscountMessage("")
                        storeDiscount()
                        const url = new URL(window.location.href)
                        url.searchParams.delete("discount")
                        window.history.replaceState({}, "", url.toString())
                        setPromoCode(e.target.value)
                      }}
                      className="h-10 min-w-0 flex-1 rounded-md border border-border px-3 text-sm"
                    />
                    <Button type="button" variant="outline" className="h-10 shrink-0 px-4" onClick={handleApplyDiscount} disabled={applyingDiscount}>
                      {applyingDiscount ? t("checkout.applying") : t("checkout.apply")}
                    </Button>
                  </div>
                  {discountMessage ? <p className={`mt-2 text-xs ${appliedDiscount ? "text-emerald-700" : "text-destructive"}`}>{discountMessage}</p> : null}
                </div>

                <Button
                  className="mt-6 w-full"
                  onClick={handlePlaceOrder}
                  disabled={
                    !paymentMethods.length || placingOrder || applyingDiscount || shippingCost === null ||
                    (isAuthenticated
                      ? !selectedAddressId || addresses.length === 0
                      : !guestForm.email || !guestForm.name || !guestForm.phone || !guestForm.street || !guestForm.city || !guestForm.zip || !guestForm.country)
                  }
                >
                  {placingOrder ? t("checkout.placingOrder") : !paymentMethods.length ? "—" : checkoutButtonLabel}
                </Button>
                <p className="mt-2 text-xs text-muted-foreground">
                  {!paymentMethods.length ? t("checkout.noPaymentAvailable") : selectedPaymentMethod === "cod"
                    ? t("checkout.codConfirmation")
                    : t("checkout.mollieRedirect")}
                </p>
                {selectedPaymentMethod === "mollie" ? (
                    <MollieMethodBadges className='flex-nowrap gap-0'/>
                ) : null}
              </aside>
            </div>
          )}
        </div>
      </main>
    </>
  )
}

export default function CheckoutPage() {
  return (
    <Suspense fallback={<div className="min-h-[60vh] bg-accent/10" />}>
      <CheckoutPageContent />
    </Suspense>
  )
}
