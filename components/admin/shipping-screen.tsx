"use client"

import { useState } from "react"
import { AdminShippingTab } from "@/components/admin/tabs/shipping-tab"
import { useTranslations } from "next-intl"

type AdminShippingRule = {
  id: string
  name: string
  countryCode: string | null
  stateCode: string | null
  minTotal: number | null
  maxTotal: number | null
  cost: number
  isActive: boolean
  sortOrder: number
  createdAt: string | null
  updatedAt: string | null
}

type ShippingForm = {
  id: string | null
  name: string
  countryCode: string
  stateCode: string
  minTotal: string
  maxTotal: string
  cost: string
  isActive: boolean
  sortOrder: string
}

function createEmptyShippingForm(): ShippingForm {
  return {
    id: null,
    name: "",
    countryCode: "",
    stateCode: "",
    minTotal: "",
    maxTotal: "",
    cost: "",
    isActive: true,
    sortOrder: "0",
  }
}

export function AdminShippingScreen({
  initialRules,
  currency,
  deliveryCountries,
}: {
  initialRules: AdminShippingRule[]
  currency: "EUR" | "USD"
  deliveryCountries: string[]
}) {
  const ta = useTranslations("admin")
  const [rules, setRules] = useState(() =>
    initialRules.map((rule) => ({
      ...rule,
      createdAt: rule.createdAt ?? "",
      updatedAt: rule.updatedAt ?? "",
    }))
  )
  const [form, setForm] = useState<ShippingForm>(createEmptyShippingForm)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState("")

  function resetShippingForm() {
    setForm(createEmptyShippingForm())
    setMessage("")
  }

  function selectShippingRule(rule: AdminShippingRule) {
    setForm({
      id: rule.id,
      name: rule.name,
      countryCode: rule.countryCode ?? "",
      stateCode: rule.stateCode ?? "",
      minTotal: rule.minTotal === null ? "" : String(rule.minTotal),
      maxTotal: rule.maxTotal === null ? "" : String(rule.maxTotal),
      cost: String(rule.cost),
      isActive: rule.isActive,
      sortOrder: String(rule.sortOrder),
    })
    setMessage("")
  }

  async function saveShippingRule() {
    setSaving(true)
    setMessage("")

    const cost = Number(form.cost)
    const minTotal = form.minTotal.trim() ? Number(form.minTotal) : null
    const maxTotal = form.maxTotal.trim() ? Number(form.maxTotal) : null
    const sortOrder = form.sortOrder.trim() ? Number(form.sortOrder) : 0

    if (!Number.isFinite(cost) || cost < 0) {
      setSaving(false)
      setMessage(ta("costNonNegative"))
      return false
    }
    if (minTotal !== null && (!Number.isFinite(minTotal) || minTotal < 0)) {
      setSaving(false)
      setMessage(ta("minTotalNonNegative"))
      return false
    }
    if (maxTotal !== null && (!Number.isFinite(maxTotal) || maxTotal < 0)) {
      setSaving(false)
      setMessage(ta("maxTotalNonNegative"))
      return false
    }
    if (minTotal !== null && maxTotal !== null && maxTotal < minTotal) {
      setSaving(false)
      setMessage(ta("maxTotalAfterMin"))
      return false
    }
    if (!Number.isFinite(sortOrder) || sortOrder < 0) {
      setSaving(false)
      setMessage(ta("sortOrderNonNegative"))
      return false
    }

    const payload = {
      ...(form.id ? { id: form.id } : {}),
      name: form.name.trim(),
      countryCode: form.countryCode.trim() || null,
      stateCode: form.stateCode.trim() || null,
      minTotal,
      maxTotal,
      cost,
      isActive: form.isActive,
      sortOrder: Math.round(sortOrder),
    }

    const response = await fetch("/api/admin/shipping", {
      method: form.id ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }).catch(() => null)

    setSaving(false)
    if (!response?.ok) {
      const data = (await response?.json?.().catch(() => null)) as { error?: string } | null
      setMessage(data?.error ?? "Failed to save shipping rule.")
      return false
    }

    const refreshResponse = await fetch("/api/admin/shipping", { cache: "no-store" }).catch(() => null)
    if (refreshResponse?.ok) {
      const data = (await refreshResponse.json().catch(() => null)) as { rules?: AdminShippingRule[] } | null
      setRules(
        Array.isArray(data?.rules)
          ? data.rules.map((rule) => ({
              ...rule,
              createdAt: rule.createdAt ?? "",
              updatedAt: rule.updatedAt ?? "",
            }))
          : []
      )
    }

    setMessage(ta("shippingRuleSaved"))
    if (!form.id) resetShippingForm()
    return true
  }

  async function deleteShippingRule(id: string) {
    const response = await fetch("/api/admin/shipping", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    }).catch(() => null)

    if (!response?.ok) {
      setMessage(ta("shippingRuleDeleteFailed"))
      return
    }

    setRules((prev) => prev.filter((rule) => rule.id !== id))
    setMessage(ta("shippingRuleDeleted"))
    if (form.id === id) resetShippingForm()
  }

  return (
    <AdminShippingTab
      currency={currency}
      deliveryCountries={deliveryCountries}
      rules={rules}
      form={form}
      saving={saving}
      message={message}
      onSelectRule={selectShippingRule}
      onNewRule={resetShippingForm}
      onDeleteRule={(id) => void deleteShippingRule(id)}
      onFormChange={(patch) => setForm((prev) => ({ ...prev, ...patch }))}
      onSaveRule={saveShippingRule}
    />
  )
}
