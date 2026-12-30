"use client"

import { useState } from "react"
import Link from "next/link"
import { useTranslations } from "next-intl"
import { Button } from "@/components/ui/button"

export function RegisterForm() {
  const t = useTranslations("auth")
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [verificationLink, setVerificationLink] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)

    const response = await fetch("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, email, password }),
    })

    const data = await response.json()
    if (!response.ok) {
      setError(t("registrationFailed"))
      setLoading(false)
      return
    }

    setMessage(t("accountCreated"))
    setVerificationLink(data.verificationLink ?? null)
    setLoading(false)
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label htmlFor="name" className="block text-sm font-medium text-foreground mb-1">
          {t("fullName")}
        </label>
        <input
          id="name"
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          minLength={2}
          className="w-full h-11 px-3 rounded-md border border-border bg-background text-foreground"
        />
      </div>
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
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {message ? <p className="text-sm text-primary">{message}</p> : null}
      {verificationLink ? (
        <p className="text-xs text-muted-foreground break-all">
          {t("devVerificationLink")} <a href={verificationLink} className="text-primary">{verificationLink}</a>
        </p>
      ) : null}
      <Button type="submit" className="w-full" disabled={loading}>
        {loading ? t("creatingAccount") : t("createAccount")}
      </Button>
      <p className="text-sm text-muted-foreground text-center">
        {t("alreadyHaveAccount")} <Link className="text-primary" href="/login">{t("signIn")}</Link>
      </p>
    </form>
  )
}
