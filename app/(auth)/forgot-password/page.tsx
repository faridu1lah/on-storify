"use client"

import { useState } from "react"
import Link from "next/link"
import { useTranslations } from "next-intl"
import { Button } from "@/components/ui/button"

export default function ForgotPasswordPage() {
  const t = useTranslations("auth")
  const [email, setEmail] = useState("")
  const [message, setMessage] = useState<string | null>(null)
  const [devLink, setDevLink] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)

    const response = await fetch("/api/auth/request-password-reset", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    })

    const data = await response.json()
    if (response.ok) {
      setMessage(t("forgotSuccess"))
      setDevLink(data.resetLink ?? null)
    }

    setLoading(false)
  }

  return (
    <>
      <main className="pt-24 min-h-[70vh]">
        <div className="mx-auto max-w-md px-6 py-16">
          <h1 className="font-serif text-3xl font-bold text-foreground mb-2">{t("forgotPassword")}</h1>
          <p className="text-sm text-muted-foreground mb-8">{t("forgotPasswordDescription")}</p>

          <form onSubmit={handleSubmit} className="space-y-4">
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full h-11 px-3 rounded-md border border-border bg-background text-foreground"
              placeholder={t("emailPlaceholder")}
            />
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? t("submitting") : t("sendResetLink")}
            </Button>
          </form>

          {message ? <p className="mt-4 text-sm text-primary">{message}</p> : null}
          {devLink ? (
            <p className="mt-2 text-xs text-muted-foreground break-all">
              {t("devLink")} <a href={devLink} className="text-primary">{devLink}</a>
            </p>
          ) : null}

          <p className="mt-6 text-sm text-muted-foreground">
            <Link href="/login" className="text-primary">{t("backToSignIn")}</Link>
          </p>
        </div>
      </main>
    </>
  )
}
