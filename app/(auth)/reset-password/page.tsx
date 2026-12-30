"use client"

import { Suspense, useState } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { useTranslations } from "next-intl"
import { Button } from "@/components/ui/button"

function ResetPasswordPageContent() {
  const t = useTranslations("auth")
  const searchParams = useSearchParams()
  const token = searchParams.get("token") || ""
  const [password, setPassword] = useState("")
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)
    setMessage(null)

    const response = await fetch("/api/auth/reset-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, password }),
    })

    const data = await response.json()
    if (!response.ok) {
      setError(t("resetFailed"))
      setLoading(false)
      return
    }

    setMessage(t("passwordUpdated"))
    setLoading(false)
  }

  return (
    <>
      <main className="pt-24 min-h-[70vh]">
        <div className="mx-auto max-w-md px-6 py-16">
          <h1 className="font-serif text-3xl font-bold text-foreground mb-2">{t("resetPassword")}</h1>
          <p className="text-sm text-muted-foreground mb-8">{t("resetPasswordDescription")}</p>

          <form onSubmit={handleSubmit} className="space-y-4">
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full h-11 px-3 rounded-md border border-border bg-background text-foreground"
              placeholder={t("newPassword")}
            />
            <Button type="submit" className="w-full" disabled={loading || !token}>
              {loading ? t("updating") : t("updatePassword")}
            </Button>
          </form>

          {error ? <p className="mt-4 text-sm text-destructive">{error}</p> : null}
          {message ? <p className="mt-4 text-sm text-primary">{message}</p> : null}

          <p className="mt-6 text-sm text-muted-foreground">
            <Link href="/login" className="text-primary">{t("backToSignIn")}</Link>
          </p>
        </div>
      </main>
    </>
  )
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div className="min-h-[60vh] bg-secondary/40" />}>
      <ResetPasswordPageContent />
    </Suspense>
  )
}
