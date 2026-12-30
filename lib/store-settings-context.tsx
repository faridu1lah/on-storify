"use client"

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react"
import { formatPrice } from "@/lib/money"
import type { SiteLanguage } from "@/i18n/config"

type StoreSettings = {
  currency: "EUR" | "USD"
  language: SiteLanguage
}

type StoreSettingsContextValue = StoreSettings & {
  updateStoreSettings: (settings: Partial<StoreSettings>) => void
}

const StoreSettingsContext = createContext<StoreSettingsContextValue | null>(null)

export function StoreSettingsProvider({
  children,
  initialSettings,
}: {
  children: ReactNode
  initialSettings: StoreSettings
}) {
  const [settings, setSettings] = useState(initialSettings)
  const updateStoreSettings = useCallback((next: Partial<StoreSettings>) => {
    setSettings((current) => ({ ...current, ...next }))
  }, [])
  const value = useMemo(() => ({ ...settings, updateStoreSettings }), [settings, updateStoreSettings])

  return (
    <StoreSettingsContext.Provider value={value}>
      {children}
    </StoreSettingsContext.Provider>
  )
}

export function useStoreSettings() {
  const context = useContext(StoreSettingsContext)
  if (!context) throw new Error("useStoreSettings must be used within StoreSettingsProvider")
  return context
}

export function useFormatPrice() {
  const { currency, language } = useStoreSettings()
  return useCallback((amount: number | string) => formatPrice(amount, currency, language), [currency, language])
}
