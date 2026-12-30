"use client"

import { lowStockThreshold, stockAlerts } from "@/lib/stock-alerts"
import { useMemo, useState } from "react"
import Image from "next/image"
import Link from "next/link"
import { Pencil, Trash2 } from "lucide-react"
import { AdminPagination, useAdminPagination } from "@/components/admin/admin-pagination"
import { AdminActionsMenu } from "@/components/admin/admin-actions-menu"
import { Button } from "@/components/ui/button"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { useStoreSettings } from "@/lib/store-settings-context"
import { formatPrice } from "@/lib/money"
import { Input } from "@/components/ui/input"
import type { Collection, Product } from "@/lib/types"
import { useTranslations } from "next-intl"

type Props = {
  products: Product[]
  collections: Pick<Collection, "slug" | "title">[]
  onDelete: (productId: string) => void
}

export function AdminProductsTab({ products, collections, onDelete }: Props) {
  const { currency, language } = useStoreSettings()
  const [search, setSearch] = useState("")
  const [collection, setCollection] = useState("")
  const [stockFilter, setStockFilter] = useState("all")
  const alerts = useMemo(() => new Map(products.map(product => [product.id, stockAlerts(product)])), [products])
  const titles = useMemo(() => new Map(collections.map(item => [item.slug, item.title])), [collections])
  const term = search.trim().toLowerCase()
  const visible = products.filter(product => {
    if (collection && product.collectionSlug !== collection) return false
    if (term) {
      const fields = [
        product.name, product.slug, product.sku, product.collectionSlug, titles.get(product.collectionSlug),
        ...product.tags, ...product.variants.flatMap(variant => [variant.sku, ...Object.values(variant.optionValues)]),
      ]
      if (!fields.some(field => field?.toLowerCase().includes(term))) return false
    }
    const items = alerts.get(product.id) ?? []
    switch (stockFilter) {
      case "available": return product.stock > 0
      case "low": return items.some(item => item.stock > 0)
      case "empty": return product.stock <= 0
      case "variant": return product.stock > 0 && items.some(item => item.stock <= 0)
      default: return true
    }
  })
  const { currentPage, paginatedItems, pageSize, showPagination, setCurrentPage } = useAdminPagination(visible, 12)
  const ta = useTranslations("admin")
  const [productToDelete, setProductToDelete] = useState<Product | null>(null)

  function confirmDelete() {
    if (!productToDelete) return
    onDelete(productToDelete.id)
    setProductToDelete(null)
  }

  return (
    <div className="-m-4 flex h-[calc(100%+2rem)] flex-col bg-card p-3 sm:-m-6 sm:h-[calc(100%+3rem)] sm:p-4 lg:-m-8 lg:h-[calc(100%+4rem)] lg:p-5">
      <div className="mb-4 grid gap-2 sm:grid-cols-[minmax(0,1fr)_180px_180px]">
        <Input
          type="search"
          value={search}
          placeholder={ta("searchProducts")}
          aria-label={ta("searchProducts")}
          onChange={event => { setSearch(event.target.value); setCurrentPage(1) }}
        />
        <select
          className="h-9 min-w-0 rounded-md border bg-background px-3 text-sm"
          aria-label={ta("collection")}
          value={collection}
          onChange={event => { setCollection(event.target.value); setCurrentPage(1) }}
        >
          <option value="">{ta("allCollections")}</option>
          {collections.map(item => <option key={item.slug} value={item.slug}>{item.title}</option>)}
        </select>
        <select
          className="h-9 min-w-0 rounded-md border bg-background px-3 text-sm"
          aria-label={ta("stockFilter")}
          value={stockFilter}
          onChange={event => {
            setStockFilter(event.target.value)
            setCurrentPage(1)
          }}
        >
          <option value="all">{ta("showAllStock")}</option>
          <option value="available">{ta("stockAvailable")}</option>
          <option value="low">{ta("showLowStock", { limit: lowStockThreshold })}</option>
          <option value="empty">{ta("stockEmpty")}</option>
          <option value="variant">{ta("variantEmpty")}</option>
        </select>
        <span className="sr-only" aria-live="polite">{visible.length}</span>
      </div>
      <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {!visible.length && <p className="py-6 text-center text-sm text-muted-foreground">{ta("noStockResults")}</p>}
        {paginatedItems.map((product) => (
          <div key={product.id} className="flex items-center justify-between rounded-lg border border-border px-2.5 py-2">
            <div className="flex min-w-0 items-center gap-3 pr-2">
              <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-md bg-secondary">
                <Image src={product.images[0]} alt={product.name} fill className="object-cover" sizes="40px" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <p className="truncate font-medium" title={product.name}>{product.name}</p>
                  {alerts.get(product.id)?.map(({ label, stock }, index) => (
                    <span
                      key={index}
                      className={`rounded px-1.5 text-[11px] leading-4 ${stock <= 0 ? "bg-red-100 text-red-900" : "bg-amber-100 text-amber-900"}`}
                    >
                      {label && label + " · "}{stock <= 0 ? ta("stockEmpty") : ta("stockRemaining", { count: stock })}
                    </span>
                  ))}
                </div>
                <p className="flex gap-1 text-xs text-muted-foreground">
                  <span className="truncate">/{product.slug}</span>
                  <span className="shrink-0">• {formatPrice(product.price, currency, language)}</span>
                </p>
              </div>
            </div>
            <div className="hidden shrink-0 gap-2 sm:flex">
              <Button size="sm" variant="outline" asChild>
                <Link href={`/admin/products/${product.id}/edit`}>
                  <Pencil className="mr-1 h-3.5 w-3.5" /> {ta("edit")}
                </Link>
              </Button>
              <Button size="sm" variant="destructive" onClick={() => setProductToDelete(product)}>
                <Trash2 className="mr-1 h-3.5 w-3.5" /> {ta("delete")}
              </Button>
            </div>
            <AdminActionsMenu label={`${product.name}`} actions={[{ label: ta("edit"), href: `/admin/products/${product.id}/edit` }, { label: ta("delete"), destructive: true, onSelect: () => setProductToDelete(product) }]} />
          </div>
        ))}
      </div>

      {showPagination ? (
        <AdminPagination currentPage={currentPage} totalItems={visible.length} pageSize={pageSize} onPageChange={setCurrentPage} />
      ) : null}

      <AlertDialog open={Boolean(productToDelete)} onOpenChange={(open) => { if (!open) setProductToDelete(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{ta("deleteProduct")}</AlertDialogTitle>
            <AlertDialogDescription>
              {ta("thisRemovesTheProductFromYourStoreExistingOrdersKeepTheirPurchasedItemDetails")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{ta("cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDelete} className="bg-destructive text-white hover:bg-destructive/90">{ta("delete")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
