"use client"

import { useEffect, useRef, useState } from "react"
import { Loader2, Search, X } from "lucide-react"
import { useTranslations } from "next-intl"

export type AddressSuggestion = {
  formatted: string
  street: string
  city: string
  state: string
  zip: string
  country: string
}

export function AddressAutocomplete({
  countries,
  onSelect,
}: {
  countries: string[]
  onSelect: (suggestion: AddressSuggestion) => void
}) {
  const t = useTranslations()
  const [query, setQuery] = useState("")
  const [suggestions, setSuggestions] = useState<AddressSuggestion[]>([])
  const [loading, setLoading] = useState(false)
  const [unavailable, setUnavailable] = useState(false)
  const requestRef = useRef(0)
  const selectedQueryRef = useRef("")

  useEffect(() => {
    const text = query.trim()
    if (text.length < 3 || text === selectedQueryRef.current) return

    const requestId = ++requestRef.current
    const controller = new AbortController()
    const timer = window.setTimeout(async () => {
      setLoading(true)
      const response = await fetch(`/api/address-autocomplete?text=${encodeURIComponent(text)}&countries=${encodeURIComponent(countries.join(","))}`, {
        signal: controller.signal,
      }).catch(() => null)
      if (controller.signal.aborted || requestId !== requestRef.current) return

      setLoading(false)
      if (!response?.ok) {
        setSuggestions([])
        setUnavailable(true)
        return
      }

      const data = (await response.json().catch(() => null)) as { suggestions?: AddressSuggestion[] } | null
      if (controller.signal.aborted) return
      setSuggestions(Array.isArray(data?.suggestions) ? data.suggestions : [])
      setUnavailable(false)
    }, 350)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [query, countries])

  return (
    <div className="relative">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
        <input
          type="text"
          value={query}
          onChange={(event) => {
            selectedQueryRef.current = ""
            setQuery(event.target.value)
            setSuggestions([])
            setUnavailable(false)
            setLoading(false)
          }}
          placeholder={t("address.searchPlaceholder")}
          className="h-10 w-full rounded-md border border-border bg-background pl-9 pr-9 text-sm"
          autoComplete="off"
        />
        {loading ? (
          <Loader2 className="absolute right-3 top-3 h-4 w-4 animate-spin text-muted-foreground" />
        ) : query ? (
          <button
            type="button"
            onClick={() => {
              setQuery("")
              setSuggestions([])
              setUnavailable(false)
            }}
            className="absolute right-2 top-2 rounded p-1 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
            aria-label={t("address.clearSearch")}
          >
            <X className="h-4 w-4" />
          </button>
        ) : null}
      </div>
      {suggestions.length > 0 ? (
        <div className="absolute z-50 mt-1 max-h-64 w-full overflow-auto rounded-md border border-border bg-background p-1 shadow-lg">
          {suggestions.map((suggestion, index) => (
            <button
              key={`${suggestion.formatted}-${index}`}
              type="button"
              className="w-full rounded px-3 py-2 text-left text-sm hover:bg-secondary"
              onClick={() => {
                onSelect(suggestion)
                selectedQueryRef.current = suggestion.formatted.trim()
                requestRef.current += 1
                setQuery(suggestion.formatted)
                setSuggestions([])
                setLoading(false)
              }}
            >
              {suggestion.formatted}
            </button>
          ))}
        </div>
      ) : null}
      <p className="mt-1 text-xs text-muted-foreground">
        {unavailable ? t("address.searchUnavailable") : t("address.searchHelp")}
      </p>
    </div>
  )
}
