"use client"

import { useEffect, useState } from "react"
import { Download, Pencil, Trash2 } from "lucide-react"
import { AdminPagination, useAdminPagination } from "@/components/admin/admin-pagination"
import { AdminActionsMenu } from "@/components/admin/admin-actions-menu"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { useFormatter, useTranslations } from "next-intl"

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
  createdAt: string
  updatedAt: string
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

type Props = {
  collections: { id?: string; title: string; image: string }[]
  brand: { name: string; logoUrl: string | null; primaryColor: string; accentColor: string; backgroundColor: string; currency: "EUR" | "USD"; language: string }
  discounts: AdminDiscount[]
  discountForm: DiscountForm
  discountSaving: boolean
  discountMessage: string
  onSelectDiscount: (discount: AdminDiscount) => void
  onNewDiscount: () => void
  onDeleteDiscount: (id: string) => void
  onFormChange: (patch: Partial<DiscountForm>) => void
  onSaveDiscount: () => Promise<boolean>
}

function DiscountFormFields({
  collections,
  discountForm,
  discountSaving,
  discountMessage,
  onFormChange,
  onSaveDiscount,
  onDeleteDiscount,
}: {
  collections: { id?: string; title: string; image: string }[]
  discountForm: DiscountForm
  discountSaving: boolean
  discountMessage: string
  onFormChange: (patch: Partial<DiscountForm>) => void
  onSaveDiscount: () => void
  onDeleteDiscount: (id: string) => void
}) {
  const ta = useTranslations("admin")
  return (
    <div className="space-y-4">
      <select className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm" value={discountForm.collectionId} onChange={(e) => onFormChange({ collectionId: e.target.value })}>
        <option value="">{ta("allCollections")}</option>
        {collections.map((collection) => collection.id ? <option key={collection.id} value={collection.id}>{collection.title}</option> : null)}
      </select>
      <textarea
        className="min-h-20 w-full rounded-md border border-border px-3 py-2 text-sm"
        maxLength={180}
        placeholder={ta("promotionalTextOptional")}
        value={discountForm.promotionalText}
        onChange={(e) => onFormChange({ promotionalText: e.target.value })}
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <input
          className="h-10 w-full rounded-md border border-border px-3 text-sm"
          placeholder={ta("discountCodePlaceholder")}
          value={discountForm.code}
          onChange={(e) => onFormChange({ code: e.target.value.toUpperCase() })}
        />
        <select
          className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
          value={discountForm.type}
          onChange={(e) => onFormChange({ type: e.target.value as DiscountForm["type"] })}
        >
          <option value="percent">{ta("percent")}</option>
          <option value="fixed">{ta("fixedAmount")}</option>
        </select>
        <input
          type="number"
          min="0"
          step="0.01"
          className="h-10 w-full rounded-md border border-border px-3 text-sm"
          placeholder={discountForm.type === "percent" ? "10" : "25"}
          value={discountForm.value}
          onChange={(e) => onFormChange({ value: e.target.value })}
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <input
          type="number"
          min="0"
          step="0.01"
          className="h-10 w-full rounded-md border border-border px-3 text-sm"
          placeholder={ta("minimumTotalOptional")}
          value={discountForm.minTotal}
          onChange={(e) => onFormChange({ minTotal: e.target.value })}
        />
        <label className="flex items-center gap-2 rounded-md border border-border px-3 text-sm">
          <input
            type="checkbox"
            checked={discountForm.isActive}
            onChange={(e) => onFormChange({ isActive: e.target.checked })}
          />
          {ta("active")}
        </label>
        <label className="flex h-10 items-center gap-2 rounded-md border border-border px-3 text-sm sm:col-span-2">
          <input
            type="checkbox"
            checked={discountForm.showInPopup}
            onChange={(e) => onFormChange({ showInPopup: e.target.checked })}
          />
          {ta("showDiscountPopup")}
        </label>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <input
          type="datetime-local"
          className="h-10 w-full rounded-md border border-border px-3 text-sm"
          value={discountForm.startsAt}
          onChange={(e) => onFormChange({ startsAt: e.target.value })}
        />
        <input
          type="datetime-local"
          className="h-10 w-full rounded-md border border-border px-3 text-sm"
          value={discountForm.endsAt}
          onChange={(e) => onFormChange({ endsAt: e.target.value })}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" onClick={onSaveDiscount} disabled={discountSaving || !discountForm.code.trim() || !discountForm.value.trim()}>
          {discountSaving ? ta("saving") : discountForm.id ? ta("updateDiscount") : ta("createDiscount")}
        </Button>
        {discountForm.id ? (
          <Button type="button" variant="destructive" onClick={() => onDeleteDiscount(discountForm.id!)}>
            <Trash2 className="mr-1 h-3.5 w-3.5" /> {ta("delete")}
          </Button>
        ) : null}
      </div>

      {discountMessage ? <p className="text-xs text-muted-foreground">{discountMessage}</p> : null}
    </div>
  )
}

export function AdminDiscountsTab({
  collections,
  brand,
  discounts,
  discountForm,
  discountSaving,
  discountMessage,
  onSelectDiscount,
  onNewDiscount,
  onDeleteDiscount,
  onFormChange,
  onSaveDiscount,
}: Props) {
  const { currentPage, paginatedItems, pageSize, showPagination, setCurrentPage } = useAdminPagination(discounts, 12)
  const t = useTranslations()
  const ta = useTranslations("admin")
  const format = useFormatter()
  const [dialogOpen, setDialogOpen] = useState(false)

  function openNewDiscount() {
    onNewDiscount()
    setDialogOpen(true)
  }

  function openDiscount(discount: AdminDiscount) {
    onSelectDiscount(discount)
    setDialogOpen(true)
  }

  async function downloadAd(discount: AdminDiscount) {
    const canvas = document.createElement("canvas")
    canvas.width = 1080
    canvas.height = 1080
    const context = canvas.getContext("2d")
    if (!context) return

    const loadImage = (src: string) => new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image()
      image.crossOrigin = "anonymous"
      image.onload = () => resolve(image)
      image.onerror = reject
      image.src = src
    })
    const collection = collections.find((item) => item.id === discount.collectionId)
    context.fillStyle = brand.primaryColor
    context.fillRect(0, 0, 1080, 1080)

    if (collection?.image) {
      const image = await loadImage(collection.image).catch(() => null)
      if (image) {
        const scale = Math.max(1080 / image.width, 1080 / image.height)
        const width = image.width * scale
        const height = image.height * scale
        context.drawImage(image, (1080 - width) / 2, (1080 - height) / 2, width, height)
      }
    }
    const colorWithAlpha = (hex: string, alpha: number) => {
      const value = hex.replace("#", "")
      if (!/^[0-9a-f]{6}$/i.test(value)) return `rgba(0,0,0,${alpha})`
      return `rgba(${parseInt(value.slice(0, 2), 16)},${parseInt(value.slice(2, 4), 16)},${parseInt(value.slice(4, 6), 16)},${alpha})`
    }
    const gradient = context.createLinearGradient(0, 180, 0, 1080)
    gradient.addColorStop(0, colorWithAlpha(brand.primaryColor, 0.12))
    gradient.addColorStop(1, colorWithAlpha(brand.primaryColor, 0.96))
    context.fillStyle = gradient
    context.fillRect(0, 0, 1080, 1080)

    if (brand.logoUrl) {
      const logo = await loadImage(brand.logoUrl).catch(() => null)
      if (logo) {
        const ratio = Math.min(260 / logo.width, 110 / logo.height)
        context.drawImage(logo, 70, 65, logo.width * ratio, logo.height * ratio)
      }
    } else {
      context.fillStyle = brand.backgroundColor
      context.font = "700 38px sans-serif"
      context.fillText(brand.name, 70, 115)
    }

    const value = discount.type === "percent"
      ? `${discount.value}%`
      : format.number(discount.value, { style: "currency", currency: brand.currency })
    const fitText = (text: string, maxWidth: number, startSize: number, minSize: number, weight = 900, family = "sans-serif") => {
      let size = startSize
      do {
        context.font = `${weight} ${size}px ${family}`
        if (context.measureText(text).width <= maxWidth) return size
        size -= 4
      } while (size >= minSize)
      context.font = `${weight} ${minSize}px ${family}`
      return minSize
    }
    context.fillStyle = brand.accentColor
    context.font = "700 34px sans-serif"
    context.fillText((discount.collectionTitle ?? t("discountAd.storeWide")).toUpperCase(), 70, 570)
    context.fillStyle = brand.backgroundColor
    const headline = `${value} ${t("discountAd.off")}`
    fitText(headline, 950, 150, 72)
    context.fillText(headline, 65, 735)

    const promo = discount.promotionalText?.trim() || t("discountAd.defaultPromo")
    context.font = "500 38px sans-serif"
    const words = promo.split(/\s+/)
    let line = ""
    let y = 810
    let lineCount = 0
    for (const word of words) {
      const next = `${line}${line ? " " : ""}${word}`
      if (context.measureText(next).width > 900 && line) {
        context.fillText(line, 70, y)
        lineCount += 1
        if (lineCount === 2) {
          line = ""
          break
        }
        line = word
        y += 50
      } else line = next
    }
    if (line) {
      const remainingWords = words.join(" ").length > promo.indexOf(line) + line.length
      let finalLine = remainingWords ? `${line}…` : line
      while (context.measureText(finalLine).width > 900 && finalLine.length > 1) finalLine = `${finalLine.slice(0, -2)}…`
      context.fillText(finalLine, 70, y)
    }

    context.save()
    context.shadowColor = "rgba(0,0,0,.18)"
    context.shadowBlur = 16
    context.shadowOffsetY = 5
    context.fillStyle = brand.accentColor
    context.beginPath()
    context.roundRect(70, 925, 520, 90, 14)
    context.fill()
    context.restore()

    context.fillStyle = colorWithAlpha(brand.primaryColor, 0.72)
    context.font = "700 20px sans-serif"
    context.fillText(t("discountAd.code").toUpperCase(), 100, 980)
    context.fillStyle = colorWithAlpha(brand.primaryColor, 0.28)
    context.fillRect(190, 947, 2, 46)
    context.fillStyle = brand.primaryColor
    fitText(discount.code, 350, 34, 24, 800, "monospace")
    context.fillText(discount.code, 220, 983)
    if (discount.endsAt) {
      context.fillStyle = brand.backgroundColor
      context.font = "400 25px sans-serif"
      context.textAlign = "right"
      context.fillText(`${t("discountAd.validUntil")} ${new Date(discount.endsAt).toLocaleDateString(brand.language)}`, 1010, 985)
      context.textAlign = "left"
    }

    const link = document.createElement("a")
    link.download = `${discount.code.toLowerCase()}-social-ad.png`
    link.href = canvas.toDataURL("image/png")
    link.click()
  }

  async function saveAndClose() {
    if (await onSaveDiscount()) setDialogOpen(false)
  }

  useEffect(() => { const handler = () => openNewDiscount(); window.addEventListener("admin:create", handler); return () => window.removeEventListener("admin:create", handler) })

  return (
    <div className="-m-4 flex h-[calc(100%+2rem)] flex-col bg-card p-3 sm:-m-6 sm:h-[calc(100%+3rem)] sm:p-4 lg:-m-8 lg:h-[calc(100%+4rem)] lg:p-5">
      <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {discounts.length === 0 ? <p className="px-2 py-3 text-xs text-muted-foreground">{ta("noDiscountsCreated")}</p> : null}
        {paginatedItems.map((discount) => (
          <div key={discount.id} className="flex items-center justify-between rounded-lg border border-border px-2.5 py-2">
            <div>
              <div className="flex items-center gap-2">
                <p className="font-medium">{discount.code}</p>
                <span className={`rounded px-2 py-0.5 text-[11px] ${discount.isActive ? "bg-emerald-100 text-emerald-700" : "bg-muted text-muted-foreground"}`}>
                  {discount.isActive ? ta("active") : ta("inactive")}
                </span>
                {discount.showInPopup ? <span className="rounded bg-primary/10 px-2 py-0.5 text-[11px] text-primary">{ta("popup")}</span> : null}
              </div>
              <p className="text-xs text-muted-foreground">
                {discount.type === "percent" ? `${discount.value}%` : format.number(discount.value, { style: "currency", currency: brand.currency })} {discount.minTotal ? `• ${ta("minimumShort")} ${format.number(discount.minTotal, { style: "currency", currency: brand.currency })}` : `• ${ta("noMinimum")}`} • {ta("updated")} {format.dateTime(new Date(discount.updatedAt), { year: "numeric", month: "numeric", day: "numeric" })} • {discount.collectionTitle ?? ta("allCollections")}
              </p>
            </div>
            <div className="hidden gap-2 sm:flex">
              <Button size="sm" variant="outline" onClick={() => void downloadAd(discount)}>
                <Download className="mr-1 h-3.5 w-3.5" /> Download Ad
              </Button>
              <Button size="sm" variant="outline" onClick={() => openDiscount(discount)}>
                <Pencil className="mr-1 h-3.5 w-3.5" /> Edit
              </Button>
              <Button size="sm" variant="destructive" onClick={() => onDeleteDiscount(discount.id)}>
                <Trash2 className="mr-1 h-3.5 w-3.5" /> Delete
              </Button>
            </div>
            <AdminActionsMenu label={ta("actionsFor", { name: discount.code })} actions={[{ label: ta("downloadAd"), onSelect: () => void downloadAd(discount) }, { label: ta("edit"), onSelect: () => openDiscount(discount) }, { label: ta("delete"), destructive: true, onSelect: () => onDeleteDiscount(discount.id) }]} />
          </div>
        ))}
      </div>

      {showPagination ? (
        <AdminPagination currentPage={currentPage} totalItems={discounts.length} pageSize={pageSize} onPageChange={setCurrentPage} />
      ) : null}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{discountForm.id ? ta("editDiscount") : ta("newDiscount")}</DialogTitle>
            <DialogDescription>
              {discountForm.id ? `Update discount code ${discountForm.code}.` : "Create a new discount code."}
            </DialogDescription>
          </DialogHeader>
          <DiscountFormFields
            collections={collections}
            discountForm={discountForm}
            discountSaving={discountSaving}
            discountMessage={discountMessage}
            onFormChange={onFormChange}
            onSaveDiscount={() => void saveAndClose()}
            onDeleteDiscount={onDeleteDiscount}
          />
        </DialogContent>
      </Dialog>
    </div>
  )
}
