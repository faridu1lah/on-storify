"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"
import { useTranslations } from "next-intl"

type NewsletterSectionProps = {
  shopName: string
  className?: string
  eyebrow?: string
  title?: string
  description?: string
  buttonLabel?: string
  disclaimer?: string
  style?: React.CSSProperties
}

export function NewsletterSection({
  shopName,
  className,
  eyebrow,
  title,
  description,
  buttonLabel,
  disclaimer,
  style,
}: NewsletterSectionProps) {
  const t = useTranslations("sections")
  const [email, setEmail] = useState("")
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState("")
  const [error, setError] = useState("")

  return (
    <section className={cn("bg-foreground py-24 lg:py-32", className)} style={style}>
      <div className="mx-auto max-w-2xl px-6 text-center lg:px-8">
        <p className="mb-3 text-xs font-medium uppercase tracking-[0.3em] text-accent">
          {eyebrow || t("newsletterEyebrow")}
        </p>
        <h2 className="font-serif text-4xl font-bold text-background md:text-5xl text-balance">
          {title || t("newsletterTitle", { shopName })}
        </h2>
        <p className="mt-4 text-base leading-relaxed text-background/60">
          {description || t("newsletterDescription")}
        </p>
        <form
          onSubmit={async (e) => {
            e.preventDefault()
            setLoading(true)
            setMessage("")
            setError("")

            const response = await fetch("/api/newsletter", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ email }),
            }).catch(() => null)

            setLoading(false)

            if (!response?.ok) {
              const data = (await response?.json?.().catch(() => null)) as { error?: string } | null
              setError(t("newsletterFailed"))
              return
            }

            setEmail("")
            setMessage(t("newsletterSuccess"))
          }}
          className="mx-auto mt-10 flex max-w-md flex-col gap-3 sm:flex-row"
        >
          <Input
            type="email"
            placeholder={t("emailPlaceholder")}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className="flex-1 border-background/20 bg-transparent text-background placeholder:text-background/40 focus-visible:ring-accent"
          />
          <Button
            type="submit"
            disabled={loading}
            className="bg-primary px-8 text-sm font-medium uppercase tracking-widest text-primary-foreground hover:bg-primary/90"
          >
            {loading ? t("subscribing") : buttonLabel || t("subscribe")}
          </Button>
        </form>
        {error ? <p className="mt-4 text-sm text-red-200">{error}</p> : null}
        {message ? <p className="mt-4 text-sm text-emerald-200">{message}</p> : null}
        <p className="mt-4 text-xs text-background/40">
          {disclaimer || t("newsletterDisclaimer")}
        </p>
      </div>
    </section>
  )
}
