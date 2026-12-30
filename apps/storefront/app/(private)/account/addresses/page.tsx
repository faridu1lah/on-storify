"use client"

import { useEffect, useState } from "react"
import { MapPin, Pencil, Plus, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { AddressAutocomplete, type AddressSuggestion } from "@/components/address-autocomplete"
import { Badge } from "@/components/ui/badge"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { getPublicCompanySettings } from "@/lib/public-company-client"
import type { Address } from "@/lib/types"
import { toast } from "sonner"
import { useTranslations } from "next-intl"

type AddressesBootstrapData = {
  addresses: Address[]
  deliveryCountries: string[]
}

let addressesBootstrapPromise: Promise<AddressesBootstrapData> | null = null
let addressesBootstrapCache: AddressesBootstrapData | null = null

async function loadAddressesBootstrapOnce() {
  if (addressesBootstrapCache) return addressesBootstrapCache
  if (addressesBootstrapPromise) return addressesBootstrapPromise

  addressesBootstrapPromise = (async () => {
    const [addressesResponse, companySettings] = await Promise.all([
      fetch("/api/account/addresses", { cache: "no-store" }).catch(() => null),
      getPublicCompanySettings(),
    ])

    const addressesData = (await addressesResponse?.json().catch(() => null)) as { addresses?: Address[] } | null
    const deliveryCountries = Array.isArray(companySettings?.deliveryCountries)
      ? companySettings.deliveryCountries.filter((code) => typeof code === "string" && code.trim().length > 0)
      : []

    const nextData: AddressesBootstrapData = {
      addresses: addressesResponse?.ok && Array.isArray(addressesData?.addresses) ? addressesData.addresses : [],
      deliveryCountries: deliveryCountries.length > 0 ? deliveryCountries : ["BE", "NL"],
    }

    addressesBootstrapCache = nextData
    addressesBootstrapPromise = null
    return nextData
  })()

  return addressesBootstrapPromise
}

function invalidateAddressesBootstrap() {
  addressesBootstrapCache = null
  addressesBootstrapPromise = null
}

const DELIVERY_COUNTRY_LABELS: Record<string, string> = {
  BE: "Belgium",
  NL: "Netherlands",
}

function normalizeCountryForForm(value: string) {
  const normalized = value.trim().toUpperCase()
  if (normalized === "BELGIUM" || normalized === "BELGIE" || normalized === "BELGIQUE") return "BE"
  if (normalized === "NETHERLANDS" || normalized === "NEDERLAND" || normalized === "THE NETHERLANDS") return "NL"
  return normalized
}

function detectCountryFromBrowser(allowedCountries: string[]) {
  if (typeof window === "undefined") return allowedCountries[0] ?? "BE"

  const byLocale =
    navigator.languages
      ?.map((locale) => {
        const match = locale.match(/[-_]([A-Za-z]{2})$/)
        return match?.[1]?.toUpperCase() ?? ""
      })
      .find((code) => allowedCountries.includes(code)) ?? ""

  if (byLocale) return byLocale

  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ""
  if (tz.includes("Brussels") && allowedCountries.includes("BE")) return "BE"
  if (tz.includes("Amsterdam") && allowedCountries.includes("NL")) return "NL"

  return allowedCountries[0] ?? "BE"
}

export default function AddressesPage() {
  const t = useTranslations()
  const [addresses, setAddresses] = useState<Address[]>([])
  const [deliveryCountries, setDeliveryCountries] = useState<string[]>(["BE", "NL"])
  const [editingAddress, setEditingAddress] = useState<Address | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)

  async function loadAddresses() {
    invalidateAddressesBootstrap()
    const response = await fetch("/api/account/addresses", { cache: "no-store" })
    const data = await response.json()
    if (response.ok) {
      setAddresses(data.addresses ?? [])
    }
  }

  useEffect(() => {
    void (async () => {
      const bootstrap = await loadAddressesBootstrapOnce()
      setAddresses(bootstrap.addresses)
      setDeliveryCountries(bootstrap.deliveryCountries)
    })()
  }, [])

  async function handleSave(address: Address) {
    const isEdit = Boolean(editingAddress)
    const method = isEdit ? "PATCH" : "POST"
    const body = isEdit ? address : { ...address, id: undefined }

    const response = await fetch("/api/account/addresses", {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    })

    if (!response.ok) {
      const data = await response.json()
      toast.error(t("account.addressSaveFailed"))
      return
    }

    toast.success(isEdit ? t("account.addressUpdated") : t("checkout.addressAdded"))
    setDialogOpen(false)
    setEditingAddress(null)
    await loadAddresses()
  }

  async function handleDelete(id: string) {
    const response = await fetch("/api/account/addresses", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    })

    if (!response.ok) {
      const data = await response.json()
      toast.error(t("account.addressRemoveFailed"))
      return
    }

    toast.success(t("account.addressRemoved"))
    await loadAddresses()
  }

  function handleSetDefault(id: string) {
    const selected = addresses.find((a) => a.id === id)
    if (!selected) return

    void handleSave({ ...selected, isDefault: true })
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h2 className="font-serif text-2xl font-bold text-foreground">{t("account.addresses")}</h2>
        <Dialog
          open={dialogOpen}
          onOpenChange={(open) => {
            setDialogOpen(open)
            if (!open) setEditingAddress(null)
          }}
        >
          <DialogTrigger asChild>
            <Button size="sm" className="bg-primary text-primary-foreground hover:bg-primary/90 text-xs font-medium uppercase tracking-wider">
              <Plus className="h-4 w-4 mr-1.5" />
              {t("account.addAddress")}
            </Button>
          </DialogTrigger>
          <DialogContent className="bg-background">
            <DialogHeader>
              <DialogTitle className="font-serif text-xl text-foreground">{editingAddress ? t("account.editAddress") : t("account.addNewAddress")}</DialogTitle>
            </DialogHeader>
            <AddressForm
              address={editingAddress}
              deliveryCountries={deliveryCountries}
              onSave={handleSave}
              onCancel={() => {
                setDialogOpen(false)
                setEditingAddress(null)
              }}
            />
          </DialogContent>
        </Dialog>
      </div>

      {addresses.length === 0 ? (
        <div className="text-center py-16">
          <MapPin className="h-12 w-12 text-muted-foreground/30 mx-auto mb-4" />
          <p className="text-muted-foreground">{t("account.noAddresses")}</p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {addresses.map((address) => (
            <div key={address.id} className="border border-border rounded-lg p-5 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-semibold text-foreground">{address.label}</h3>
                  {address.isDefault && <Badge className="bg-primary text-primary-foreground text-[10px] uppercase tracking-wider">{t("account.default")}</Badge>}
                </div>
                <div className="flex gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-muted-foreground hover:text-foreground"
                    onClick={() => {
                      setEditingAddress(address)
                      setDialogOpen(true)
                    }}
                    aria-label={t("account.editAddress")}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-muted-foreground hover:text-destructive"
                    onClick={() => handleDelete(address.id)}
                    aria-label={t("account.deleteAddress")}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
              <div className="text-sm text-muted-foreground leading-relaxed">
                <p className="text-foreground font-medium">{address.name}</p>
                <p>{address.street}</p>
                <p>{[address.city, [address.state, address.zip].filter(Boolean).join(" ")].filter(Boolean).join(", ")}</p>
                <p>{address.country === "BE" ? t("checkout.belgium") : address.country === "NL" ? t("checkout.netherlands") : DELIVERY_COUNTRY_LABELS[address.country] ?? address.country}</p>
                <p className="mt-1">{address.phone}</p>
              </div>
              {!address.isDefault && (
                <button onClick={() => handleSetDefault(address.id)} className="text-xs font-medium text-primary hover:text-primary/80 transition-colors self-start">
                  {t("account.setDefault")}
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function AddressForm({
  address,
  deliveryCountries,
  onSave,
  onCancel,
}: {
  address: Address | null
  deliveryCountries: string[]
  onSave: (address: Address) => void
  onCancel: () => void
}) {
  const t = useTranslations()
  const [form, setForm] = useState({
    label: address?.label ?? "",
    name: address?.name ?? "",
    street: address?.street ?? "",
    city: address?.city ?? "",
    state: address?.state ?? "",
    zip: address?.zip ?? "",
    country: address?.country ? normalizeCountryForForm(address.country) : detectCountryFromBrowser(deliveryCountries),
    phone: address?.phone ?? "",
    isDefault: address?.isDefault ?? false,
  })

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    onSave({
      id: address?.id ?? "",
      ...form,
    })
  }

  function applySuggestion(suggestion: AddressSuggestion) {
    setForm((current) => ({
      ...current,
      street: suggestion.street,
      city: suggestion.city,
      state: suggestion.state,
      zip: suggestion.zip,
      country: suggestion.country,
    }))
  }

  const inputClass = "w-full h-10 px-3 text-sm bg-background border border-border rounded-md text-foreground"
  const countryOptions = form.country && !deliveryCountries.includes(form.country)
    ? [form.country, ...deliveryCountries]
    : deliveryCountries

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-medium text-muted-foreground mb-1.5">{t("checkout.label")}</label>
          <input type="text" value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} placeholder={t("account.labelPlaceholder")} className={inputClass} required />
        </div>
        <div>
          <label className="block text-xs font-medium text-muted-foreground mb-1.5">{t("checkout.fullName")}</label>
          <input type="text" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={inputClass} required />
        </div>
      </div>
      <AddressAutocomplete countries={deliveryCountries} onSelect={applySuggestion} />
      <div>
        <label className="block text-xs font-medium text-muted-foreground mb-1.5">{t("checkout.street")}</label>
        <input type="text" value={form.street} onChange={(e) => setForm({ ...form, street: e.target.value })} className={inputClass} required />
      </div>
      <div className="grid grid-cols-3 gap-4">
        <div>
          <label className="block text-xs font-medium text-muted-foreground mb-1.5">{t("checkout.city")}</label>
          <input type="text" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} className={inputClass} required />
        </div>
        <div>
          <label className="block text-xs font-medium text-muted-foreground mb-1.5">{t("checkout.state")}</label>
          <input type="text" value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} className={inputClass} />
        </div>
        <div>
          <label className="block text-xs font-medium text-muted-foreground mb-1.5">{t("checkout.zip")}</label>
          <input type="text" value={form.zip} onChange={(e) => setForm({ ...form, zip: e.target.value })} className={inputClass} required />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-medium text-muted-foreground mb-1.5">{t("account.country")}</label>
          <select
            value={form.country}
            onChange={(e) => setForm({ ...form, country: e.target.value })}
            className={inputClass}
            required
          >
            {countryOptions.map((code) => (
              <option key={code} value={code}>
                {code === "BE" ? t("checkout.belgium") : code === "NL" ? t("checkout.netherlands") : DELIVERY_COUNTRY_LABELS[code] ?? code}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-muted-foreground mb-1.5">{t("checkout.phone")}</label>
          <input type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className={inputClass} required />
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm text-muted-foreground">
        <input type="checkbox" checked={form.isDefault} onChange={(e) => setForm({ ...form, isDefault: e.target.checked })} />
        {t("account.setDefaultAddress")}
      </label>
      <div className="flex justify-end gap-3 pt-2">
        <Button type="button" variant="outline" onClick={onCancel} className="text-sm">
          {t("checkout.cancel")}
        </Button>
        <Button type="submit" className="bg-primary text-primary-foreground hover:bg-primary/90 text-sm">
          {address ? t("account.updateAddress") : t("account.addAddress")}
        </Button>
      </div>
    </form>
  )
}
