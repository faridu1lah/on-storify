"use client"

import { useEffect, useState } from "react"
import { Pencil, Trash2 } from "lucide-react"
import { AdminPagination, useAdminPagination } from "@/components/admin/admin-pagination"
import { AdminActionsMenu } from "@/components/admin/admin-actions-menu"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { useTranslations } from "next-intl"
import { useStoreSettings } from "@/lib/store-settings-context"
import { formatPrice } from "@/lib/money"

type ShippingRule = {
  id: string
  name: string
  countryCode: string | null
  stateCode: string | null
  minTotal: number | null
  maxTotal: number | null
  cost: number
  isActive: boolean
  sortOrder: number
  createdAt: string
  updatedAt: string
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

type Props = {
  currency: "EUR" | "USD"
  deliveryCountries: string[]
  rules: ShippingRule[]
  form: ShippingForm
  saving: boolean
  message: string
  onSelectRule: (rule: ShippingRule) => void
  onNewRule: () => void
  onDeleteRule: (id: string) => void
  onFormChange: (patch: Partial<ShippingForm>) => void
  onSaveRule: () => Promise<boolean>
}

function ShippingFormFields({
  currency,
  deliveryCountries,
  form,
  saving,
  message,
  onDeleteRule,
  onFormChange,
  onSaveRule,
  getCountryLabel,
}: {
  currency: "EUR" | "USD"
  deliveryCountries: string[]
  form: ShippingForm
  saving: boolean
  message: string
  onDeleteRule: (id: string) => void
  onFormChange: (patch: Partial<ShippingForm>) => void
  onSaveRule: () => void
  getCountryLabel: (code: string | null) => string
}) {
  const ta = useTranslations("admin")
  return (
    <div className="space-y-4">
      <div className="grid gap-2 md:grid-cols-[1fr_180px_120px]">
        <input
          className="h-10 w-full rounded-md border border-border px-3 text-sm"
          placeholder={ta("ruleName")}
          value={form.name}
          onChange={(e) => onFormChange({ name: e.target.value })}
        />
        <select
          className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
          value={form.countryCode}
          onChange={(e) => onFormChange({ countryCode: e.target.value })}
        >
          <option value="">{ta("allCountries")}</option>
          {deliveryCountries.map((code) => (
            <option key={code} value={code}>
              {getCountryLabel(code)}
            </option>
          ))}
        </select>
        <input
          className="h-10 w-full rounded-md border border-border px-3 text-sm uppercase"
          placeholder={ta("state")}
          maxLength={16}
          value={form.stateCode}
          onChange={(e) => onFormChange({ stateCode: e.target.value.toUpperCase() })}
        />
      </div>

      <div className="grid gap-2 md:grid-cols-3">
        <input
          type="number"
          min="0"
          step="0.01"
          className="h-10 w-full rounded-md border border-border px-3 text-sm"
          placeholder={ta("minTotalCurrency", { currency })}
          value={form.minTotal}
          onChange={(e) => onFormChange({ minTotal: e.target.value })}
        />
        <input
          type="number"
          min="0"
          step="0.01"
          className="h-10 w-full rounded-md border border-border px-3 text-sm"
          placeholder={ta("maxTotalCurrency", { currency })}
          value={form.maxTotal}
          onChange={(e) => onFormChange({ maxTotal: e.target.value })}
        />
        <input
          type="number"
          min="0"
          step="0.01"
          className="h-10 w-full rounded-md border border-border px-3 text-sm"
          placeholder={ta("shippingCostCurrency", { currency })}
          value={form.cost}
          onChange={(e) => onFormChange({ cost: e.target.value })}
        />
      </div>

      <div className="grid gap-2 md:grid-cols-[1fr_160px]">
        <label className="flex items-center gap-2 rounded-md border border-border px-3 text-sm">
          <input type="checkbox" checked={form.isActive} onChange={(e) => onFormChange({ isActive: e.target.checked })} />
          {ta("active")}
        </label>
        <input
          type="number"
          min="0"
          step="1"
          className="h-10 w-full rounded-md border border-border px-3 text-sm"
          placeholder={ta("sortOrder")}
          value={form.sortOrder}
          onChange={(e) => onFormChange({ sortOrder: e.target.value })}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" onClick={onSaveRule} disabled={saving || !form.name.trim() || !form.cost.trim()}>
          {saving ? ta("saving") : form.id ? ta("updateRule") : ta("createRule")}
        </Button>
        {form.id ? (
          <Button type="button" variant="destructive" onClick={() => onDeleteRule(form.id!)}>
            <Trash2 className="mr-1 h-3.5 w-3.5" /> {ta("delete")}
          </Button>
        ) : null}
      </div>

      {message ? <p className="text-xs text-muted-foreground">{message}</p> : null}
    </div>
  )
}

export function AdminShippingTab({
  currency,
  deliveryCountries,
  rules,
  form,
  saving,
  message,
  onSelectRule,
  onNewRule,
  onDeleteRule,
  onFormChange,
  onSaveRule,
}: Props) {
  const { language } = useStoreSettings()
  const { currentPage, paginatedItems, pageSize, showPagination, setCurrentPage } = useAdminPagination(rules, 12)
  const ta = useTranslations("admin")
  const [dialogOpen, setDialogOpen] = useState(false)
  const countryLabelMap: Record<string, string> = {
    BE: "Belgium",
    NL: "Netherlands",
  }

  function getCountryLabel(code: string | null) {
    if (!code) return ta("allCountries")
    return countryLabelMap[code] ?? code
  }

  function openNewRule() {
    onNewRule()
    setDialogOpen(true)
  }

  function openRule(rule: ShippingRule) {
    onSelectRule(rule)
    setDialogOpen(true)
  }

  async function saveAndClose() {
    if (await onSaveRule()) setDialogOpen(false)
  }

  useEffect(() => { const handler = () => openNewRule(); window.addEventListener("admin:create", handler); return () => window.removeEventListener("admin:create", handler) })

  return (
    <div className="-m-4 flex h-[calc(100%+2rem)] flex-col bg-card p-3 sm:-m-6 sm:h-[calc(100%+3rem)] sm:p-4 lg:-m-8 lg:h-[calc(100%+4rem)] lg:p-5">
      <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {rules.length === 0 ? <p className="px-2 py-3 text-xs text-muted-foreground">{ta("noShippingRulesYet")}</p> : null}
        {paginatedItems.map((rule) => (
          <div key={rule.id} className="flex items-center justify-between rounded-lg border border-border px-2.5 py-2">
            <div>
              <div className="flex items-center gap-2">
                <p className="font-medium">{rule.name}</p>
                <span className={`rounded px-2 py-0.5 text-[11px] ${rule.isActive ? "bg-emerald-100 text-emerald-700" : "bg-muted text-muted-foreground"}`}>
                  {rule.isActive ? "Active" : "Inactive"}
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                {getCountryLabel(rule.countryCode)}{rule.stateCode ? ` / ${rule.stateCode}` : ""} • Cost {formatPrice(rule.cost, currency, language)} • Range {formatPrice(rule.minTotal ?? 0, currency, language)} to {rule.maxTotal == null ? "∞" : formatPrice(rule.maxTotal, currency, language)}
              </p>
            </div>
            <div className="hidden gap-2 sm:flex">
              <Button size="sm" variant="outline" onClick={() => openRule(rule)}>
                <Pencil className="mr-1 h-3.5 w-3.5" /> Edit
              </Button>
              <Button size="sm" variant="destructive" onClick={() => onDeleteRule(rule.id)}>
                <Trash2 className="mr-1 h-3.5 w-3.5" /> Delete
              </Button>
            </div>
            <AdminActionsMenu label={`Actions for ${rule.name}`} actions={[{ label: "Edit", onSelect: () => openRule(rule) }, { label: "Delete", destructive: true, onSelect: () => onDeleteRule(rule.id) }]} />
          </div>
        ))}
      </div>

      {showPagination ? (
        <AdminPagination currentPage={currentPage} totalItems={rules.length} pageSize={pageSize} onPageChange={setCurrentPage} />
      ) : null}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{form.id ? "Edit Shipping Rule" : "New Shipping Rule"}</DialogTitle>
            <DialogDescription>{form.id ? `Update ${form.name}.` : "Create a new delivery pricing rule."}</DialogDescription>
          </DialogHeader>
          <ShippingFormFields
            currency={currency}
            deliveryCountries={deliveryCountries}
            form={form}
            saving={saving}
            message={message}
            onDeleteRule={onDeleteRule}
            onFormChange={onFormChange}
            onSaveRule={() => void saveAndClose()}
            getCountryLabel={getCountryLabel}
          />
        </DialogContent>
      </Dialog>
    </div>
  )
}
