"use client"
import { shopStorageKey } from "@/lib/browser-storage"


import Link from "next/link"
import { usePathname } from "next/navigation"
import { useSyncExternalStore } from "react"
import { Check, Cookie, ExternalLink } from "lucide-react"
import { useTranslations } from "next-intl"
import { Button } from "@/components/ui/button"

const STORAGE_KEY = "cookie-notice-dismissed"

function subscribe(notify: () => void) {
  window.addEventListener("storage", notify)
  window.addEventListener("cookie-dismissed", notify)
  return () => {
    window.removeEventListener("storage", notify)
    window.removeEventListener("cookie-dismissed", notify)
  }
}

export function CookieNotice() {
  const pathname = usePathname()
  const t = useTranslations()
  const visible = useSyncExternalStore(subscribe, () => localStorage.getItem(shopStorageKey(STORAGE_KEY)) !== "true", () => false)

  if (!visible || pathname.startsWith("/admin")) return null

  function dismiss() {
    window.localStorage.setItem(shopStorageKey(STORAGE_KEY), "true")
    window.dispatchEvent(new Event("cookie-dismissed"))
  }

  return (
    <aside
      aria-label={t("cookies.title")}
      className="fixed bottom-4 left-4 z-50 w-[calc(100%-2rem)] max-w-md rounded-lg border border-border bg-background p-5 text-sm text-foreground shadow-lg"
    >
      <p className="flex items-center gap-2 text-base font-semibold">
        <Cookie className="size-5 text-primary" aria-hidden="true" />
        {t("cookies.title")}
      </p>
      <p className="mt-2 leading-6 text-muted-foreground">{t("cookies.message")}</p>
      <p className="mt-2 leading-6 text-muted-foreground">{t("cookies.details")}</p>
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <Button asChild variant="outline">
          <Link href="/privacy-policy">
            <ExternalLink className="size-4" aria-hidden="true" />
            {t("cookies.privacyLink")}
          </Link>
        </Button>
        <Button type="button" onClick={dismiss}>
          <Check className="size-4" aria-hidden="true" />
          {t("cookies.understand")}
        </Button>
      </div>
    </aside>
  )
}
