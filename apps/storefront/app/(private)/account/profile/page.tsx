"use client"

import ShopImage from "next/image"
import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { useSession } from "@/lib/session-context"
import { toast } from "sonner"
import { useTranslations } from "next-intl"

type ProfileBootstrapData = {
  profile: {
    name?: string
    email?: string
    phone?: string
    newsletterSubscribed?: boolean
  } | null
  twoFactorEnabled: boolean
  hasPendingSetup: boolean
}

let profileBootstrapPromise: Promise<ProfileBootstrapData> | null = null
let profileBootstrapCache: ProfileBootstrapData | null = null

async function loadProfileBootstrap(userName?: string) {
  if (profileBootstrapCache) return profileBootstrapCache
  if (profileBootstrapPromise) return profileBootstrapPromise

  profileBootstrapPromise = (async () => {
    const [profileRes, twoFactorRes] = await Promise.all([
      fetch("/api/account/profile", { cache: "no-store" }).catch(() => null),
      fetch("/api/account/2fa", { cache: "no-store" }).catch(() => null),
    ])
    const [profileData, twoFactorData] = await Promise.all([
      profileRes?.json().catch(() => null) as Promise<{ profile?: { name?: string; email?: string; phone?: string; newsletterSubscribed?: boolean } } | null | undefined>,
      twoFactorRes?.json().catch(() => null) as Promise<{ twoFactorEnabled?: boolean; hasPendingSetup?: boolean } | null | undefined>,
    ])

    const next: ProfileBootstrapData = {
      profile: profileRes?.ok
        ? {
            name: profileData?.profile?.name ?? userName ?? "",
            email: profileData?.profile?.email ?? "",
            phone: profileData?.profile?.phone ?? "",
            newsletterSubscribed: Boolean(profileData?.profile?.newsletterSubscribed),
          }
        : {
            name: userName ?? "",
            email: "",
            phone: "",
            newsletterSubscribed: false,
          },
      twoFactorEnabled: Boolean(twoFactorRes?.ok && twoFactorData?.twoFactorEnabled),
      hasPendingSetup: Boolean(twoFactorRes?.ok && twoFactorData?.hasPendingSetup),
    }

    profileBootstrapCache = next
    profileBootstrapPromise = null
    return next
  })()

  return profileBootstrapPromise
}

function invalidateProfileBootstrap() {
  profileBootstrapCache = null
  profileBootstrapPromise = null
}

export default function ProfilePage() {
  const t = useTranslations()
  const { user } = useSession()
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [phone, setPhone] = useState("")
  const [newsletterSubscribed, setNewsletterSubscribed] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(false)
  const [hasPendingSetup, setHasPendingSetup] = useState(false)
  const [setupSecret, setSetupSecret] = useState("")
  const [setupQrDataUrl, setSetupQrDataUrl] = useState("")
  const [setupCode, setSetupCode] = useState("")
  const [disableCode, setDisableCode] = useState("")
  const [twoFactorBusy, setTwoFactorBusy] = useState(false)

  useEffect(() => {
    void (async () => {
      const data = await loadProfileBootstrap(user?.name)
      setName(data.profile?.name ?? "")
      setEmail(data.profile?.email ?? "")
      setPhone(data.profile?.phone ?? "")
      setNewsletterSubscribed(Boolean(data.profile?.newsletterSubscribed))
      setTwoFactorEnabled(data.twoFactorEnabled)
      setHasPendingSetup(data.hasPendingSetup)
      setLoading(false)
    })()
  }, [user])

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)

    const response = await fetch("/api/account/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, email, phone, newsletterSubscribed }),
    })

    if (response.ok) {
      const data = (await response.json().catch(() => null)) as { profile?: { name: string; email: string; phone: string; newsletterSubscribed: boolean }; emailVerificationSent?: boolean } | null
      if (data?.profile) {
        invalidateProfileBootstrap()
        setName(data.profile.name)
        setEmail(data.profile.email)
        setPhone(data.profile.phone ?? "")
        setNewsletterSubscribed(Boolean(data.profile.newsletterSubscribed))
      }
      toast.success(data?.emailVerificationSent ? "Check your new email address to confirm the change." : t("account.profileUpdated"))
    } else {
      const data = (await response.json().catch(() => null)) as { error?: string } | null
      toast.error(t("account.profileFailed"))
    }

    setSaving(false)
  }

  if (loading) {
    return <p className="text-sm text-muted-foreground">{t("account.loadingProfile")}</p>
  }

  async function startTwoFactorSetup() {
    setTwoFactorBusy(true)
    const response = await fetch("/api/account/2fa", { method: "POST" })
    const data = (await response.json().catch(() => null)) as { secret?: string; qrDataUrl?: string; error?: string } | null
    setTwoFactorBusy(false)
    if (!response.ok || !data?.secret || !data?.qrDataUrl) {
      toast.error(t("account.twoFactorStartFailed"))
      return
    }
    invalidateProfileBootstrap()
    setSetupSecret(data.secret)
    setSetupQrDataUrl(data.qrDataUrl)
    setHasPendingSetup(true)
    toast.success(t("account.scanQr"))
  }

  async function confirmTwoFactorSetup() {
    setTwoFactorBusy(true)
    const response = await fetch("/api/account/2fa", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: setupCode }),
    })
    const data = (await response.json().catch(() => null)) as { error?: string } | null
    setTwoFactorBusy(false)
    if (!response.ok) {
      toast.error(t("account.verifyFailed"))
      return
    }
    invalidateProfileBootstrap()
    setTwoFactorEnabled(true)
    setHasPendingSetup(false)
    setSetupCode("")
    setSetupSecret("")
    setSetupQrDataUrl("")
    toast.success(t("account.twoFactorEnabled"))
  }

  async function disableTwoFactor() {
    setTwoFactorBusy(true)
    const response = await fetch("/api/account/2fa", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: disableCode }),
    })
    const data = (await response.json().catch(() => null)) as { error?: string } | null
    setTwoFactorBusy(false)
    if (!response.ok) {
      toast.error(t("account.twoFactorDisableFailed"))
      return
    }
    invalidateProfileBootstrap()
    setTwoFactorEnabled(false)
    setHasPendingSetup(false)
    setDisableCode("")
    toast.success(t("account.twoFactorDisabled"))
  }

  return (
    <div className="space-y-8">
      <h2 className="font-serif text-2xl font-bold text-foreground mb-6">{t("account.profile")}</h2>
      <div className="grid gap-6 md:grid-cols-2">
      <div className="max-w-lg rounded-xl border border-border p-4">
      <form onSubmit={handleSave} className="max-w-lg">
        <div className="flex flex-col gap-6">
          <div>
            <label htmlFor="name" className="block text-xs font-semibold uppercase tracking-widest text-foreground mb-2">
              {t("checkout.fullName")}
            </label>
            <input
              id="name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full h-11 px-4 text-sm bg-background border border-border rounded-md text-foreground"
              required
            />
          </div>

          <div>
            <label htmlFor="email" className="block text-xs font-semibold uppercase tracking-widest text-foreground mb-2">
              {t("checkout.email")}
            </label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full h-11 px-4 text-sm bg-background border border-border rounded-md text-foreground"
              required
            />
          </div>

          <div>
            <label htmlFor="phone" className="block text-xs font-semibold uppercase tracking-widest text-foreground mb-2">
              {t("checkout.phone")}
            </label>
            <input
              id="phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full h-11 px-4 text-sm bg-background border border-border rounded-md text-foreground"
            />
          </div>

          <label className="flex items-start gap-3 rounded-md border border-border bg-background px-4 py-3 text-sm text-foreground">
            <input
              type="checkbox"
              checked={newsletterSubscribed}
              onChange={(e) => setNewsletterSubscribed(e.target.checked)}
              className="mt-0.5"
            />
            <span>
              <span className="block font-medium">{t("account.marketingEmails")}</span>
              <span className="mt-1 block text-muted-foreground">
                {t("account.marketingHelp")}
              </span>
            </span>
          </label>

          <Button type="submit" size="lg" className="w-fit" disabled={saving}>
            {saving ? t("account.saving") : t("account.saveChanges")}
          </Button>
        </div>
      </form>
      </div>
      <div className="max-w-lg rounded-xl border border-border p-4">
        <h3 className="text-base font-semibold text-foreground">{t("account.twoFactor")}</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          {t("account.twoFactorHelp")}
        </p>

        {!twoFactorEnabled && !hasPendingSetup ? (
          <div className="mt-4">
            <Button type="button" onClick={() => void startTwoFactorSetup()} disabled={twoFactorBusy}>
              {twoFactorBusy ? t("account.starting") : t("account.setupTwoFactor")}
            </Button>
          </div>
        ) : null}

        {hasPendingSetup && !twoFactorEnabled ? (
          <div className="mt-4 space-y-3">
            {setupQrDataUrl ? (
              <ShopImage unoptimized width={176} height={176} src={setupQrDataUrl} alt={t("account.scanQr")} className="h-44 w-44 rounded border border-border" />
            ) : null}
            <p className="text-xs text-muted-foreground">{t("account.manualKey")}: {setupSecret}</p>
            <div>
              <label htmlFor="setup-code" className="block text-xs font-semibold uppercase tracking-widest text-foreground mb-2">
                {t("account.enterCode")}
              </label>
              <input
                id="setup-code"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                value={setupCode}
                onChange={(e) => setSetupCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                className="w-full h-11 px-4 text-sm bg-background border border-border rounded-md text-foreground"
              />
            </div>
            <Button type="button" onClick={() => void confirmTwoFactorSetup()} disabled={twoFactorBusy || setupCode.length !== 6}>
              {twoFactorBusy ? t("account.verifying") : t("account.enableTwoFactor")}
            </Button>
          </div>
        ) : null}

        {twoFactorEnabled ? (
          <div className="mt-4 space-y-3">
            <p className="text-sm text-foreground">{t("account.twoFactorCurrentlyEnabled")}</p>
            <div>
              <label htmlFor="disable-code" className="block text-xs font-semibold uppercase tracking-widest text-foreground mb-2">
                {t("account.enterDisableCode")}
              </label>
              <input
                id="disable-code"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                value={disableCode}
                onChange={(e) => setDisableCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                className="w-full h-11 px-4 text-sm bg-background border border-border rounded-md text-foreground"
              />
            </div>
            <Button type="button" variant="destructive" onClick={() => void disableTwoFactor()} disabled={twoFactorBusy || disableCode.length !== 6}>
              {twoFactorBusy ? t("account.disabling") : t("account.disableTwoFactor")}
            </Button>
          </div>
        ) : null}
      </div>
      </div>

    </div>
  )
}
