"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import { Button } from "@/components/ui/button"

export function LoginForm({ next = "/account" }: { next?: string }) {
  const t = useTranslations("auth")
  const router = useRouter()
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [totpCode, setTotpCode] = useState("")
  const [requiresTwoFactor, setRequiresTwoFactor] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)

    const response = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, totpCode: requiresTwoFactor ? totpCode : undefined }),
    })

    const data = await response.json()
    if (!response.ok) {
      if (data?.requiresTwoFactor) {
        setRequiresTwoFactor(true)
      }
      const errorMessages: Record<string, string> = {
        INVALID_CREDENTIALS: t("invalidCredentials"),
        EMAIL_NOT_VERIFIED: t("emailNotVerified"),
        TOTP_REQUIRED: t("totpRequired"),
        INVALID_TOTP: t("invalidTotp"),
      }
      setError(errorMessages[data?.code] ?? t("loginFailed"))
      setLoading(false)
      return
    }

    window.dispatchEvent(new Event("auth-changed"))
    router.push(data?.redirectTo || next)
    router.refresh()
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label htmlFor="email" className="block text-sm font-medium text-foreground mb-1">
          {t("email")}
        </label>
        <input
          id="email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          className="w-full h-11 px-3 rounded-md border border-border bg-background text-foreground"
        />
      </div>
      <div>
        <label htmlFor="password" className="block text-sm font-medium text-foreground mb-1">
          {t("password")}
        </label>
        <input
          id="password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          minLength={8}
          className="w-full h-11 px-3 rounded-md border border-border bg-background text-foreground"
        />
      </div>
      {requiresTwoFactor ? (
        <div>
          <label htmlFor="totp" className="block text-sm font-medium text-foreground mb-1">
            {t("authenticatorCode")}
          </label>
          <input
            id="totp"
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            value={totpCode}
            onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            required
            className="w-full h-11 px-3 rounded-md border border-border bg-background text-foreground"
            placeholder={t("sixDigitCode")}
          />
        </div>
      ) : null}
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <p className="text-xs text-right">
        <Link className="text-primary" href="/forgot-password">{t("forgotPasswordLink")}</Link>
      </p>
      <Button type="submit" className="w-full" disabled={loading}>
        {loading ? t("signingIn") : t("signIn")}
      </Button>
      <p className="text-sm text-muted-foreground text-center">
        {t("noAccount")} <Link className="text-primary" href="/register">{t("createOne")}</Link>
      </p>
    </form>
  )
}
