"use client"

import { Suspense, useState } from "react"
import { useSearchParams } from "next/navigation"
import Link from "next/link"
import { useTranslations } from "next-intl"
import { Button } from "@/components/ui/button"

function VerifyEmailPageContent() {
  const t = useTranslations("auth")
  const searchParams = useSearchParams()
  const token = searchParams.get("token") || ""
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function handleVerify() {
    setLoading(true)
    setMessage(null)
    setError(null)

    const response = await fetch("/api/auth/verify-email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    })

    const data = await response.json()
    if (!response.ok) {
      setError(t("verificationFailed"))
      setLoading(false)
      return
    }

    setMessage(t("emailVerified"))
    setLoading(false)
  }

  return (
    <>
      <main className="pt-24 min-h-[70vh]">
        <div className="mx-auto max-w-md px-6 py-16">
          <h1 className="font-serif text-3xl font-bold text-foreground mb-4">{t("verifyEmail")}</h1>
          <p className="text-sm text-muted-foreground mb-6">{t("verifyEmailDescription")}</p>
          {error ? <p className="mb-4 text-sm text-destructive">{error}</p> : null}
          {message ? <p className="mb-4 text-sm text-primary">{message}</p> : null}
          <Button onClick={handleVerify} disabled={!token || loading} className="w-full mb-4">
            {loading ? t("verifying") : t("verifyEmail")}
          </Button>
          <p className="text-sm text-muted-foreground text-center">
            <Link href="/login" className="text-primary">{t("backToSignIn")}</Link>
          </p>
        </div>
      </main>
    </>
  )
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<div className="min-h-[60vh] bg-secondary/40" />}>
      <VerifyEmailPageContent />
    </Suspense>
  )
}
