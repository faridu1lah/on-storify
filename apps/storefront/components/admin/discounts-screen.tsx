"use client"

import { useState } from "react"
import { AdminDiscountsTab } from "@/components/admin/tabs/discounts-tab"

type AdminDiscount = {
  id: string
  code: string
  type: "percent" | "fixed"
  value: number
  minTotal: number | null
  startsAt: string | null
  endsAt: string | null
  isActive: boolean
  showInPopup: boolean
  collectionId: string | null
  collectionSlug: string | null
  collectionTitle: string | null
  promotionalText: string | null
  createdAt: string | null
  updatedAt: string | null
}

type DiscountForm = {
  id: string | null
  code: string
  type: "percent" | "fixed"
  value: string
  minTotal: string
  startsAt: string
  endsAt: string
  isActive: boolean
  showInPopup: boolean
  collectionId: string
  promotionalText: string
}

function createEmptyDiscountForm(): DiscountForm {
  return {
    id: null,
    code: "",
    type: "percent",
    value: "",
    minTotal: "",
    startsAt: "",
    endsAt: "",
    isActive: true,
    showInPopup: false,
    collectionId: "",
    promotionalText: "",
  }
}

export function AdminDiscountsScreen({ initialDiscounts, collections, brand }: { initialDiscounts: AdminDiscount[]; collections: { id?: string; title: string; image: string }[]; brand: { name: string; logoUrl: string | null; primaryColor: string; accentColor: string; backgroundColor: string; currency: "EUR" | "USD"; language: string } }) {
  const [discounts, setDiscounts] = useState(() =>
    initialDiscounts.map((discount) => ({
      ...discount,
      createdAt: discount.createdAt ?? "",
      updatedAt: discount.updatedAt ?? "",
    }))
  )
  const [discountForm, setDiscountForm] = useState<DiscountForm>(createEmptyDiscountForm)
  const [discountSaving, setDiscountSaving] = useState(false)
  const [discountMessage, setDiscountMessage] = useState("")

  function resetDiscountForm() {
    setDiscountForm(createEmptyDiscountForm())
    setDiscountMessage("")
  }

  function selectDiscount(discount: AdminDiscount) {
    const toLocalDateTimeInput = (value: string | null) => (value ? new Date(value).toISOString().slice(0, 16) : "")

    setDiscountForm({
      id: discount.id,
      code: discount.code,
      type: discount.type,
      value: String(discount.value),
      minTotal: discount.minTotal === null ? "" : String(discount.minTotal),
      startsAt: toLocalDateTimeInput(discount.startsAt),
      endsAt: toLocalDateTimeInput(discount.endsAt),
      isActive: discount.isActive,
      showInPopup: discount.showInPopup,
      collectionId: discount.collectionId ?? "",
      promotionalText: discount.promotionalText ?? "",
    })
    setDiscountMessage("")
  }

  async function saveDiscount() {
    setDiscountSaving(true)
    setDiscountMessage("")

    const toIsoOrNull = (value: string) => (value.trim() ? new Date(value).toISOString() : null)
    const valueNumber = Number(discountForm.value)
    const minTotalNumber = discountForm.minTotal.trim() ? Number(discountForm.minTotal) : null

    if (!Number.isFinite(valueNumber) || valueNumber <= 0) {
      setDiscountSaving(false)
      setDiscountMessage("Discount value must be greater than zero.")
      return false
    }

    if (minTotalNumber !== null && (!Number.isFinite(minTotalNumber) || minTotalNumber < 0)) {
      setDiscountSaving(false)
      setDiscountMessage("Minimum total must be zero or more.")
      return false
    }

    const payload = {
      ...(discountForm.id ? { id: discountForm.id } : {}),
      code: discountForm.code.trim().toUpperCase(),
      type: discountForm.type,
      value: valueNumber,
      minTotal: minTotalNumber,
      startsAt: toIsoOrNull(discountForm.startsAt),
      endsAt: toIsoOrNull(discountForm.endsAt),
      isActive: discountForm.isActive,
      showInPopup: discountForm.showInPopup,
      collectionId: discountForm.collectionId || null,
      promotionalText: discountForm.promotionalText.trim() || null,
    }

    const response = await fetch("/api/admin/discounts", {
      method: discountForm.id ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }).catch(() => null)

    setDiscountSaving(false)
    if (!response?.ok) {
      const data = (await response?.json?.().catch(() => null)) as { error?: string } | null
      setDiscountMessage(data?.error ?? "Failed to save discount.")
      return false
    }

    const refreshResponse = await fetch("/api/admin/discounts", { cache: "no-store" }).catch(() => null)
    if (refreshResponse?.ok) {
      const data = (await refreshResponse.json().catch(() => null)) as { discounts?: AdminDiscount[] } | null
      setDiscounts(
        Array.isArray(data?.discounts)
          ? data.discounts.map((discount) => ({
              ...discount,
              createdAt: discount.createdAt ?? "",
              updatedAt: discount.updatedAt ?? "",
            }))
          : []
      )
    }

    setDiscountMessage("Discount saved.")
    if (!discountForm.id) {
      resetDiscountForm()
    }
    return true
  }

  async function deleteDiscount(id: string) {
    const response = await fetch("/api/admin/discounts", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    }).catch(() => null)

    if (!response?.ok) {
      setDiscountMessage("Failed to delete discount.")
      return
    }

    setDiscounts((prev) => prev.filter((discount) => discount.id !== id))
    setDiscountMessage("Discount deleted.")
    if (discountForm.id === id) resetDiscountForm()
  }

  return (
    <AdminDiscountsTab
      collections={collections}
      brand={brand}
      discounts={discounts}
      discountForm={discountForm}
      discountSaving={discountSaving}
      discountMessage={discountMessage}
      onSelectDiscount={selectDiscount}
      onNewDiscount={resetDiscountForm}
      onDeleteDiscount={(id) => void deleteDiscount(id)}
      onFormChange={(patch) => setDiscountForm((prev) => ({ ...prev, ...patch }))}
      onSaveDiscount={saveDiscount}
    />
  )
}
