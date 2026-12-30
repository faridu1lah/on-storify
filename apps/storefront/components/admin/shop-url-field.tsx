"use client"

import { useState } from "react"
import { useTranslations } from "next-intl"
import { useHydrated } from "@/hooks/use-hydrated"
import { normalizeShopOrigin } from "@/lib/shop-origin"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

export function useShopUrl(initial: string) {
  const t = useTranslations("admin")
  const hydrated = useHydrated()
  const [draft, setDraft] = useState<string | null>(initial || null)
  const value = draft ?? (hydrated ? window.location.origin : "")
  const origin = normalizeShopOrigin(value)
  const field = (
    <div className="space-y-1.5">
      <label htmlFor="shop-url" className="text-xs font-medium text-muted-foreground">{t("shopUrl")}</label>
      <div className="flex flex-wrap gap-2">
        <Input id="shop-url" type="url" required className="min-w-40 flex-1 bg-background"
          value={value} onChange={event => setDraft(event.target.value)} aria-invalid={hydrated && !origin}
          placeholder="https://example.com" aria-describedby="shop-url-help" />
        <Button type="button" variant="outline" onClick={() => setDraft(window.location.origin)}>{t("detectUrl")}</Button>
      </div>
      <p id="shop-url-help" className={`text-xs ${hydrated && !origin ? "text-destructive" : "text-muted-foreground"}`}>
        {hydrated && !origin ? t("invalidUrl") : t("shopUrlHelp")}
      </p>
    </div>
  )
  const confirm = () => Boolean(origin && (origin === initial || window.confirm(t("confirmUrl", { origin }))))
  return { origin, field, confirm }
}
