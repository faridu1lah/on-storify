import Link from "next/link"
import { ChevronRight } from "lucide-react"
import { cn } from "@/lib/utils"
import { useTranslations } from "next-intl"

interface BreadcrumbItem {
  label: string
  href?: string
}

type BreadcrumbNavProps = {
  items: BreadcrumbItem[]
  tone?: "default" | "inverse"
}

export function BreadcrumbNav({ items, tone = "default" }: BreadcrumbNavProps) {
  const t = useTranslations("common")
  const isInverse = tone === "inverse"

  return (
    <nav
      aria-label={t("breadcrumb")}
      className={cn(
        "flex items-center gap-1.5 text-sm",
        isInverse && "text-white [text-shadow:0_1px_2px_rgba(0,0,0,0.45)]"
      )}
    >
      {items.map((item, i) => (
        <span key={item.label} className="flex items-center gap-1.5">
          {i > 0 && (
            <ChevronRight
              className={cn(
                "h-3.5 w-3.5",
                isInverse ? "text-white/60" : "text-muted-foreground/50"
              )}
            />
          )}
          {item.href ? (
            <Link
              href={item.href}
              className={cn(
                "transition-colors",
                isInverse
                  ? "text-white/72 hover:text-white"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {item.label}
            </Link>
          ) : (
            <span aria-current={i === items.length - 1 ? "page" : undefined} className={cn("font-medium", isInverse ? "text-white" : "text-foreground")}>{item.label}</span>
          )}
        </span>
      ))}
    </nav>
  )
}
