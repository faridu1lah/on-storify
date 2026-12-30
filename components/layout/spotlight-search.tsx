"use client"

import { useDeferredValue, useEffect, useState } from "react"
import Image from "next/image"
import { useRouter } from "next/navigation"
import { Clock3, LoaderCircle, Search, Sparkles, X } from "lucide-react"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@/components/ui/command"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { useFormatPrice } from "@/lib/store-settings-context"
import type { Product } from "@/lib/types"
import { cn } from "@/lib/utils"
import type { PublicMenuItem } from "@/lib/services/menus.service"
import { useTranslations } from "next-intl"

type SpotlightSearchProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  quickLinks: PublicMenuItem[]
}

type ProductSearchResponse = {
  products: Product[]
  suggestions: Product[]
}

export function SpotlightSearch({ open, onOpenChange, quickLinks }: SpotlightSearchProps) {
  const t = useTranslations("search")
  const router = useRouter()
  const [query, setQuery] = useState("")
  const deferredQuery = useDeferredValue(query.trim())
  const [products, setProducts] = useState<Product[]>([])
  const [suggestions, setSuggestions] = useState<Product[]>([])
  const [loadedQuery, setLoadedQuery] = useState<string | null>(null)
  const loading = loadedQuery !== deferredQuery
  if (!open && query) setQuery("")
  if (!open && loadedQuery !== null) setLoadedQuery(null)

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault()
        onOpenChange(!open)
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [onOpenChange, open])

  useEffect(() => {
    if (!open) return

    const controller = new AbortController()
    const params = new URLSearchParams({ limit: "8" })
    if (deferredQuery) {
      params.set("q", deferredQuery)
    }


    fetch(`/api/products?${params.toString()}`, {
      signal: controller.signal,
      cache: "no-store",
    })
      .then(async (response) => {
        if (!response.ok) {
          throw new Error("Failed to fetch products")
        }

        return (await response.json()) as ProductSearchResponse
      })
      .then((data) => {
        if (controller.signal.aborted) return
        setProducts(data.products)
        setSuggestions(data.suggestions)
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return
        setProducts([])
        setSuggestions([])
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoadedQuery(deferredQuery)
        }
      })

    return () => controller.abort()
  }, [deferredQuery, open])

  function goTo(href: string) {
    onOpenChange(false)
    router.push(href)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="inset-0 h-dvh w-screen max-w-none translate-x-0 translate-y-0 gap-0 overflow-hidden rounded-none border-0 bg-background p-0 shadow-2xl sm:inset-auto sm:top-[12vh] sm:left-1/2 sm:h-auto sm:w-full sm:max-w-2xl sm:-translate-x-1/2 sm:translate-y-0 sm:rounded-lg sm:border sm:border-border/70"
      >
        <DialogHeader className="sr-only">
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("description")}</DialogDescription>
        </DialogHeader>
        <Command
          shouldFilter={false}
          className="bg-transparent [&_[data-slot=command-input-wrapper]]:h-16 [&_[data-slot=command-input-wrapper]]:gap-3 [&_[data-slot=command-input-wrapper]]:border-b-0 [&_[data-slot=command-input-wrapper]]:px-5 [&_[data-slot=command-input-wrapper]_svg]:h-6 [&_[data-slot=command-input-wrapper]_svg]:w-6"
        >
          <div className="relative border-b">
            <CommandInput
              value={query}
              onValueChange={setQuery}
              placeholder={t("placeholder")}
              className="h-16 pr-16 text-base sm:text-[1.2rem]"
            />
            <DialogClose asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="absolute top-1/2 right-3 h-10 w-10 -translate-y-1/2 rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground"
                aria-label={t("close")}
              >
                <X className="h-5 w-5" />
              </Button>
            </DialogClose>
          </div>
        <div className="flex items-center justify-between border-b px-4 py-2 text-xs text-muted-foreground">
          <span>{deferredQuery ? t("liveResults") : t("suggestionsAndLinks")}</span>
          <span className="inline-flex items-center gap-2">
            {t("press")}
            <CommandShortcut className="rounded border px-1.5 py-0.5 tracking-normal">Esc</CommandShortcut>
            {t("toClose")}
          </span>
        </div>
        <CommandList className="max-h-none flex-1 sm:max-h-[70vh] sm:flex-none">
          {loading ? (
            <div className="flex items-center justify-center gap-2 px-4 py-10 text-sm text-muted-foreground">
              <LoaderCircle className="h-4 w-4 animate-spin" />
              {t("searching")}
            </div>
          ) : null}

          {!loading && !deferredQuery ? (
            <>
              {quickLinks.length > 0 ? (
                <>
                  <CommandGroup heading={t("quickLinks")}>
                    {quickLinks.map((link) => (
                      <CommandItem key={link.id} value={link.label} onSelect={() => goTo(link.href)} className="rounded-xl px-3 py-3">
                        <Search className="h-4 w-4" />
                        <span>{link.label}</span>
                      </CommandItem>
                    ))}
                  </CommandGroup>
                  <CommandSeparator />
                </>
              ) : null}
              <CommandGroup heading={t("suggestedProducts")}>
                {suggestions.map((product) => (
                  <ProductResultItem key={product.id} product={product} onSelect={() => goTo(`/shop/${product.slug}`)} />
                ))}
              </CommandGroup>
            </>
          ) : null}

          {!loading && deferredQuery ? (
            <>
              {products.length > 0 ? (
                <CommandGroup heading={t("products")}>
                  {products.map((product) => (
                    <ProductResultItem key={product.id} product={product} onSelect={() => goTo(`/shop/${product.slug}`)} />
                  ))}
                </CommandGroup>
              ) : (
                <CommandEmpty>{t("noMatches", { query: deferredQuery })}</CommandEmpty>
              )}
            </>
          ) : null}
        </CommandList>
        <div className="flex items-center justify-between border-t px-4 py-3 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5" />
            {t("spotlight")}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Clock3 className="h-3.5 w-3.5" />
            {t("shortcut")}
          </span>
        </div>
        </Command>
      </DialogContent>
    </Dialog>
  )
}

function ProductResultItem({ product, onSelect }: { product: Product; onSelect: () => void }) {
  const formatPrice = useFormatPrice()
  const t = useTranslations("search")
  const isSale = Boolean(product.originalPrice && product.originalPrice > product.price)

  return (
    <CommandItem
      value={`${product.name} ${product.collectionSlug} ${product.tags.join(" ")}`}
      onSelect={onSelect}
      className="rounded-xl px-2.5 py-2"
    >
      <div className="flex w-full items-center gap-2.5">
        <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-lg bg-secondary">
          <Image
            src={product.images[0]}
            alt={product.imageAlts[0] || product.name}
            fill
            sizes="44px"
            className="object-cover"
          />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="truncate text-sm font-medium text-foreground">{product.name}</p>
            {product.isNew ? <Badge className="h-4 rounded-full px-1.5 text-[9px]">{t("new")}</Badge> : null}
            {product.isBestseller ? (
              <Badge variant="secondary" className="h-4 rounded-full px-1.5 text-[9px]">
                {t("bestseller")}
              </Badge>
            ) : null}
          </div>
          <p className="truncate text-xs text-muted-foreground">
            {product.collectionSlug.replace(/-/g, " ")}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-sm font-semibold text-foreground">{formatPrice(product.price)}</p>
          <p className={cn("text-xs", isSale ? "text-primary" : "text-muted-foreground")}>
            {product.stock > 0 ? (isSale ? t("onSale") : t("inStock")) : t("soldOut")}
          </p>
        </div>
      </div>
    </CommandItem>
  )
}
