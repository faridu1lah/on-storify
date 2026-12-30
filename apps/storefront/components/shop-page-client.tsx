"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { SlidersHorizontal, Sparkles, Star, X } from "lucide-react"
import { ProductCard } from "@/components/product-card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { Slider } from "@/components/ui/slider"
import { useFormatPrice } from "@/lib/store-settings-context"
import { cn } from "@/lib/utils"
import { useTranslations } from "next-intl"
import type { Product } from "@/lib/types"

type SortValue = "featured" | "newest" | "price-asc" | "price-desc" | "name-asc"

function toggleValue(values: string[], nextValue: string) {
  return values.includes(nextValue) ? values.filter((value) => value !== nextValue) : [...values, nextValue]
}

function getVisiblePages(currentPage: number, totalPages: number) {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, index) => index + 1)
  }

  if (currentPage <= 3) {
    return [1, 2, 3, 4, "ellipsis-end", totalPages] as const
  }

  if (currentPage >= totalPages - 2) {
    return [1, "ellipsis-start", totalPages - 3, totalPages - 2, totalPages - 1, totalPages] as const
  }

  return [1, "ellipsis-start", currentPage - 1, currentPage, currentPage + 1, "ellipsis-end", totalPages] as const
}

function PriceRangeFilter({
  bounds,
  value,
  label,
  samePriceLabel,
  onCommit,
}: {
  bounds: readonly [number, number]
  value: [number, number]
  label: string
  samePriceLabel: string
  onCommit: (value: [number, number]) => void
}) {
  const formatPrice = useFormatPrice()
  const [draft, setDraft] = useState<[number, number]>(value)
  const commitTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const adjustable = bounds[0] !== bounds[1]

  const [lastValue, setLastValue] = useState(value)
  if (lastValue !== value) {
    setLastValue(value)
    setDraft(value)
  }
  useEffect(() => () => {
    if (commitTimeoutRef.current) clearTimeout(commitTimeoutRef.current)
  }, [value])

  function scheduleCommit(next: [number, number]) {
    if (commitTimeoutRef.current) clearTimeout(commitTimeoutRef.current)
    commitTimeoutRef.current = setTimeout(() => onCommit(next), 150)
  }

  function commitImmediately(next: [number, number]) {
    if (commitTimeoutRef.current) clearTimeout(commitTimeoutRef.current)
    commitTimeoutRef.current = null
    onCommit(next)
  }

  return (
    <section>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-xs font-semibold uppercase tracking-[0.28em] text-foreground">{label}</h2>
        <p className="text-sm font-medium text-foreground">{formatPrice(draft[0])} - {formatPrice(draft[1])}</p>
      </div>
      {adjustable ? (
        <div className="mt-5 px-1 py-2">
          <Slider
            min={bounds[0]}
            max={bounds[1]}
            step={1}
            minStepsBetweenThumbs={0}
            value={draft}
            onValueChange={(next) => {
              if (next.length !== 2) return
              const range: [number, number] = [next[0], next[1]]
              setDraft(range)
              scheduleCommit(range)
            }}
            onValueCommit={(next) => next.length === 2 && commitImmediately([next[0], next[1]])}
          />
        </div>
      ) : (
        <div className="mt-5">
          <div className="h-1.5 rounded-full bg-muted" />
          <p className="mt-3 text-xs text-muted-foreground">{samePriceLabel}</p>
        </div>
      )}
    </section>
  )
}

export function ShopPageClient({ products, showCollectionFilter = true, productsPerRow = 3 }: { products: Product[]; showCollectionFilter?: boolean; productsPerRow?: 3 | 4 | 5 }) {
  const t = useTranslations()
  const sortOptions: Array<{ value: SortValue; label: string }> = [
    { value: "featured", label: t("shop.sortFeatured") },
    { value: "newest", label: t("shop.sortNewest") },
    { value: "price-asc", label: t("shop.sortPriceLowHigh") },
    { value: "price-desc", label: t("shop.sortPriceHighLow") },
    { value: "name-asc", label: t("shop.sortName") },
  ]
  const itemsPerPage = productsPerRow * 2
  const productGridClass = productsPerRow === 5 ? "lg:grid-cols-5" : productsPerRow === 4 ? "lg:grid-cols-4" : "lg:grid-cols-3"
  const collections = useMemo(
    () =>
      Array.from(new Set(products.map((product) => product.collectionSlug)))
        .sort((a, b) => a.localeCompare(b))
        .map((slug) => ({
          value: slug,
          label: slug.replace(/-/g, " ").replace(/\b\w/g, (match) => match.toUpperCase()),
          count: products.filter((product) => product.collectionSlug === slug).length,
        })),
    [products]
  )

  const colors = useMemo(
    () => Array.from(new Map(products.flatMap((product) => {
      const usedValues = new Set(product.variants.flatMap((variant) => Object.values(variant.optionValues)))
      return (product.options ?? [])
        .filter((option) => option.type === "color")
        .flatMap((option) => option.values)
        .filter((value) => usedValues.has(value.label))
        .map((value) => [value.label.toLowerCase(), { name: value.label, value: value.colorCode || "transparent" }] as const)
    })).values()).sort((a, b) => a.name.localeCompare(b.name)),
    [products]
  )

  const sizes = useMemo(
    () =>
      Array.from(new Set(products.flatMap((product) => product.variants.map(v => v.optionValues.Size)).map((size) => size?.trim()).filter((size): size is string => Boolean(size))))
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true })),
    [products]
  )

  const priceRangeBounds = useMemo(() => {
    const prices = products.map((product) => product.price)
    const min = prices.length > 0 ? Math.min(...prices) : 0
    const max = prices.length > 0 ? Math.max(...prices) : 0

    return [min, max] as const
  }, [products])
  const [sortBy, setSortBy] = useState<SortValue>("featured")
  const [selectedCollections, setSelectedCollections] = useState<string[]>([])
  const [selectedColors, setSelectedColors] = useState<string[]>([])
  const [selectedSizes, setSelectedSizes] = useState<string[]>([])
  const [priceRange, setPriceRange] = useState<[number, number]>([priceRangeBounds[0], priceRangeBounds[1]])
  const [showInStockOnly, setShowInStockOnly] = useState(false)
  const [showOnSaleOnly, setShowOnSaleOnly] = useState(false)
  const [showNewOnly, setShowNewOnly] = useState(false)
  const [showBestsellersOnly, setShowBestsellersOnly] = useState(false)
  const [minimumRating, setMinimumRating] = useState<number | null>(null)
  const [page, setPage] = useState(1)
  const [filterOpen, setFilterOpen] = useState(false)

  const [previousBounds, setPreviousBounds] = useState(priceRangeBounds)
  if (previousBounds[0] !== priceRangeBounds[0] || previousBounds[1] !== priceRangeBounds[1]) {
    setPreviousBounds(priceRangeBounds)
    setPriceRange([...priceRangeBounds])
  }

  const filtered = useMemo(() => {
    let result = [...products]

    if (selectedCollections.length > 0) {
      result = result.filter((product) => selectedCollections.includes(product.collectionSlug))
    }

    if (selectedColors.length > 0) {
      result = result.filter((product) =>
        product.variants.some((variant) => Object.entries(variant.optionValues).some(([optionName, value]) =>
          product.options?.some((option) => option.name === optionName && option.type === "color") && selectedColors.includes(value.toLowerCase())
        ))
      )
    }

    if (selectedSizes.length > 0) {
      result = result.filter((product) => product.variants.some((variant) => selectedSizes.includes(variant.optionValues.Size ?? "")))
    }

    result = result.filter((product) => product.price >= priceRange[0] && product.price <= priceRange[1])

    if (showInStockOnly) {
      result = result.filter((product) => product.stock > 0)
    }

    if (showOnSaleOnly) {
      result = result.filter((product) => Boolean(product.originalPrice && product.originalPrice > product.price))
    }

    if (showNewOnly) {
      result = result.filter((product) => product.isNew)
    }

    if (showBestsellersOnly) {
      result = result.filter((product) => product.isBestseller)
    }

    if (minimumRating) result = result.filter((product) => (product.ratingAverage ?? 0) >= minimumRating)

    switch (sortBy) {
      case "newest":
        result.sort((a, b) => Number(b.isNew) - Number(a.isNew) || Number(b.isFeatured) - Number(a.isFeatured))
        break
      case "price-asc":
        result.sort((a, b) => a.price - b.price)
        break
      case "price-desc":
        result.sort((a, b) => b.price - a.price)
        break
      case "name-asc":
        result.sort((a, b) => a.name.localeCompare(b.name))
        break
      default:
        result.sort(
          (a, b) =>
            Number(b.isFeatured) - Number(a.isFeatured) ||
            Number(b.isBestseller) - Number(a.isBestseller) ||
            Number(b.isNew) - Number(a.isNew)
        )
        break
    }

    return result
  }, [
    priceRange,
    products,
    selectedCollections,
    selectedColors,
    selectedSizes,
    showBestsellersOnly,
    showInStockOnly,
    showNewOnly,
    showOnSaleOnly,
    minimumRating,
    sortBy,
  ])

  const totalPages = Math.max(1, Math.ceil(filtered.length / itemsPerPage))
  const paginated = filtered.slice((page - 1) * itemsPerPage, page * itemsPerPage)
  const visiblePages = getVisiblePages(page, totalPages)
  const activeFilterCount =
    selectedCollections.length +
    selectedColors.length +
    selectedSizes.length +
    Number(showInStockOnly) +
    Number(showOnSaleOnly) +
    Number(showNewOnly) +
    Number(showBestsellersOnly) +
    Number(minimumRating !== null) +
    Number(priceRange[0] !== priceRangeBounds[0] || priceRange[1] !== priceRangeBounds[1])

  if (page > totalPages) setPage(totalPages)

  const resetFilters = () => {
    setSelectedCollections([])
    setSelectedColors([])
    setSelectedSizes([])
    setPriceRange([priceRangeBounds[0], priceRangeBounds[1]])
    setShowInStockOnly(false)
    setShowOnSaleOnly(false)
    setShowNewOnly(false)
    setShowBestsellersOnly(false)
    setMinimumRating(null)
    setPage(1)
  }

  const filterPanel = (
    <div className="space-y-8">
      <div className="flex items-center justify-between gap-3 py-2">
        <h2 className="text-xs font-semibold uppercase tracking-[0.28em] text-foreground">{t("shop.filters")}</h2>
        {activeFilterCount > 0 && (
          <Button type="button" variant="ghost" className="h-fit p-0 text-xs font-medium text-primary hover:bg-transparent hover:text-primary/80" onClick={resetFilters}>
            {t("shop.reset")}
          </Button>
        )}
      </div>

      {showCollectionFilter && (
        <section>
          <h2 className="text-xs font-semibold uppercase tracking-[0.28em] text-foreground">{t("shop.collections")}</h2>
        <div className="mt-4 space-y-3">
          {collections.map((collection) => (
            <label key={collection.value} className="flex cursor-pointer items-center justify-between gap-3 text-sm">
              <span className="flex items-center gap-3">
                <Checkbox
                  checked={selectedCollections.includes(collection.value)}
                  onCheckedChange={() => {
                    setSelectedCollections((current) => toggleValue(current, collection.value))
                    setPage(1)
                  }}
                />
                <span>{collection.label}</span>
              </span>
              <span className="text-xs text-muted-foreground">{collection.count}</span>
            </label>
          ))}
        </div>
        </section>
      )}

      {sizes.length > 0 && (
        <section>
          <h2 className="text-xs font-semibold uppercase tracking-[0.28em] text-foreground">{t("shop.sizes")}</h2>
          <div className="mt-4 flex flex-wrap gap-2">
            {sizes.map((size) => {
              const isActive = selectedSizes.includes(size)

              return (
                <button
                  key={size}
                  type="button"
                  onClick={() => {
                    setSelectedSizes((current) => toggleValue(current, size))
                    setPage(1)
                  }}
                  className={cn(
                    "min-w-10 rounded-md border px-3 py-2 text-sm transition-colors",
                    isActive
                      ? "border-primary bg-primary/8 text-foreground"
                      : "border-border bg-background text-muted-foreground hover:border-primary/40 hover:text-foreground"
                  )}
                >
                  {size}
                </button>
              )
            })}
          </div>
        </section>
      )}

      <PriceRangeFilter
        bounds={priceRangeBounds}
        value={priceRange}
        label={t("shop.price")}
        samePriceLabel={t("shop.samePrice")}
        onCommit={(next) => {
          setPriceRange(next)
          setPage(1)
        }}
      />

      <section>
        <h2 className="text-xs font-semibold uppercase tracking-[0.28em] text-foreground">{t("shop.reviews")}</h2>
        <div className="mt-4 space-y-2">
          {[5, 4, 3, 2, 1].map((rating) => (
            <button key={rating} type="button" onClick={() => { setMinimumRating(minimumRating === rating ? null : rating); setPage(1) }} className={cn("flex w-full items-center gap-2 rounded-md border px-3 py-2 text-sm transition-colors", minimumRating === rating ? "border-primary bg-primary/8 text-foreground" : "border-border bg-background text-muted-foreground hover:border-primary/40 hover:text-foreground")}>
              <span className="flex">{[1,2,3,4,5].map((star) => <Star key={star} className={cn("h-3.5 w-3.5", star <= rating ? "fill-amber-400 text-amber-400" : "text-muted-foreground/25")} />)}</span>
              <span>{rating === 5 ? t("shop.fiveStars") : t("shop.andUp")}</span>
            </button>
          ))}
        </div>
      </section>

      <section>
        <h2 className="text-xs font-semibold uppercase tracking-[0.28em] text-foreground">{t("shop.productType")}</h2>
        <div className="mt-4 space-y-3">
          <label className="flex cursor-pointer items-center gap-3 text-sm">
            <Checkbox
              checked={showInStockOnly}
              onCheckedChange={(checked) => {
                setShowInStockOnly(Boolean(checked))
                setPage(1)
              }}
            />
            {t("shop.inStockOnly")}
          </label>
          <label className="flex cursor-pointer items-center gap-3 text-sm">
            <Checkbox
              checked={showOnSaleOnly}
              onCheckedChange={(checked) => {
                setShowOnSaleOnly(Boolean(checked))
                setPage(1)
              }}
            />
            {t("shop.onSale")}
          </label>
          <label className="flex cursor-pointer items-center gap-3 text-sm">
            <Checkbox
              checked={showNewOnly}
              onCheckedChange={(checked) => {
                setShowNewOnly(Boolean(checked))
                setPage(1)
              }}
            />
            {t("shop.newArrivals")}
          </label>
          <label className="flex cursor-pointer items-center gap-3 text-sm">
            <Checkbox
              checked={showBestsellersOnly}
              onCheckedChange={(checked) => {
                setShowBestsellersOnly(Boolean(checked))
                setPage(1)
              }}
            />
            {t("shop.bestsellers")}
          </label>
        </div>
      </section>

      {colors.length > 0 && (
        <section>
          <h2 className="text-xs font-semibold uppercase tracking-[0.28em] text-foreground">{t("shop.colors")}</h2>
          <div className="mt-4 flex flex-wrap gap-2">
            {colors.map((color) => {
              const isActive = selectedColors.includes(color.name.toLowerCase())

              return (
                <button
                  key={color.name}
                  type="button"
                  onClick={() => {
                    setSelectedColors((current) => toggleValue(current, color.name.toLowerCase()))
                    setPage(1)
                  }}
                  className={cn(
                    "flex items-center gap-2 rounded-md border px-3 py-2 text-sm transition-colors",
                    isActive
                      ? "border-primary bg-primary/8 text-foreground"
                      : "border-border bg-background text-muted-foreground hover:border-primary/40 hover:text-foreground"
                  )}
                >
                  <span className="h-3 w-3 rounded-full border border-black/10" style={{ backgroundColor: color.value }} />
                  {color.name}
                </button>
              )
            })}
          </div>
        </section>
      )}
    </div>
  )

  return (
    <div className="mx-auto max-w-7xl px-6 py-12 lg:px-8 lg:py-16">
      <div className="flex gap-12">
        <aside className="hidden w-56 shrink-0 lg:block">
          <div className="sticky top-24">
            {filterPanel}
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          <div>
            <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm text-muted-foreground">
                  {filtered.length} {filtered.length === 1 ? t("shop.product") : t("shop.products")}
                </p>
              </div>

              <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3 sm:flex sm:flex-row sm:items-center">
                <Sheet open={filterOpen} onOpenChange={setFilterOpen}>
                  <SheetTrigger asChild>
                    <Button variant="outline" size="sm" className="justify-center lg:hidden">
                      <SlidersHorizontal className="mr-2 h-4 w-4" />
                      {t("shop.filters")}
                      {activeFilterCount > 0 && (
                        <span className="ml-2 rounded-full bg-primary px-2 py-0.5 text-xs text-primary-foreground">
                          {activeFilterCount}
                        </span>
                      )}
                    </Button>
                  </SheetTrigger>
                  <SheetContent side="left" className="w-80 overflow-y-auto bg-background p-0">
                    <SheetHeader className="border-b border-border px-5 py-4 text-left">
                      <SheetTitle>{t("shop.filters")}</SheetTitle>
                      <SheetDescription>{t("shop.refine")}</SheetDescription>
                    </SheetHeader>
                    <div className="px-5 py-6">
                      {filterPanel}
                    </div>
                  </SheetContent>
                </Sheet>

                <div className="flex min-w-0 items-center gap-3">
                  <span className="text-sm font-medium text-muted-foreground whitespace-nowrap">{t("shop.sortBy")}</span>
                  <Select
                    value={sortBy}
                    onValueChange={(value: SortValue) => {
                      setSortBy(value)
                      setPage(1)
                    }}
                  >
                    <SelectTrigger className="w-full min-w-0 bg-background sm:w-[220px]">
                      <SelectValue placeholder={t("shop.sortProducts")} />
                    </SelectTrigger>
                    <SelectContent>
                      {sortOptions.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>

            {paginated.length > 0 ? (
              <>
                <div id="products" className={cn("grid gap-6 sm:grid-cols-2 md:grid-cols-3", productGridClass)}>
                  {paginated.map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      imageSizes={`(min-width: 1280px) ${Math.ceil(960 / productsPerRow)}px, (min-width: 1024px) ${Math.ceil(80 / productsPerRow)}vw, (min-width: 768px) 33vw, (min-width: 640px) 50vw, 100vw`}
                    />
                  ))}
                </div>

                {totalPages > 1 && (
                  <div className="mt-10">
                    <Pagination>
                      <PaginationContent>
                        <PaginationItem>
                          <PaginationPrevious
                            href="#products"
                            onClick={(event) => {
                              event.preventDefault()
                              setPage((currentPage) => Math.max(1, currentPage - 1))
                            }}
                            className={cn(page === 1 && "pointer-events-none opacity-50")}
                          />
                        </PaginationItem>

                        {visiblePages.map((item, index) =>
                          typeof item === "number" ? (
                            <PaginationItem key={item}>
                              <PaginationLink
                                href="#products"
                                isActive={page === item}
                                onClick={(event) => {
                                  event.preventDefault()
                                  setPage(item)
                                }}
                              >
                                {item}
                              </PaginationLink>
                            </PaginationItem>
                          ) : (
                            <PaginationItem key={`${item}-${index}`}>
                              <PaginationEllipsis />
                            </PaginationItem>
                          )
                        )}

                        <PaginationItem>
                          <PaginationNext
                            href="#products"
                            onClick={(event) => {
                              event.preventDefault()
                              setPage((currentPage) => Math.min(totalPages, currentPage + 1))
                            }}
                            className={cn(page === totalPages && "pointer-events-none opacity-50")}
                          />
                        </PaginationItem>
                      </PaginationContent>
                    </Pagination>
                  </div>
                )}
              </>
            ) : (
              <div className="mt-10 rounded-[1.5rem] border border-dashed border-border bg-background/70 px-6 py-12 text-center">
                <Sparkles className="mx-auto h-9 w-9 text-primary/70" />
                <h2 className="mt-4 text-xl font-semibold text-foreground">{t("shop.noMatches")}</h2>
                <p className="mt-2 text-sm text-muted-foreground">
                  {t("shop.noMatchesHelp")}
                </p>
                <Button variant="outline" className="mt-6" onClick={resetFilters}>
                  {t("shop.clearFilters")}
                </Button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
