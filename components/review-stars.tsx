"use client"

import { Star } from "lucide-react"
import { useTranslations } from "next-intl"

export function Stars({ value, interactive, onChange }: { value: number; interactive?: boolean; onChange?: (rating: number) => void }) {
  const t = useTranslations("common")
  return (
    <span className="flex gap-0.5" role={interactive ? "group" : "img"} aria-label={t("stars", { value })}>
      {[1, 2, 3, 4, 5].map((rating) => {
        const color = rating <= value ? "fill-amber-400 text-amber-400" : "text-muted-foreground/30"
        return interactive ? (
          <button
            type="button"
            key={rating}
            onClick={() => onChange?.(rating)}
            aria-pressed={rating === value}
            aria-label={t("stars", { value: rating })}
          >
            <Star aria-hidden="true" className={`h-6 w-6 ${color}`} />
          </button>
        ) : (
          <Star key={rating} aria-hidden="true" className={`h-4 w-4 ${color}`} />
        )
      })}
    </span>
  )
}
