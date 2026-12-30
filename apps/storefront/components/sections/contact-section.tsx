"use client"

import { useState } from "react"
import { Clock, Mail, MapPin, Phone } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useTranslations } from "next-intl"

export type ContactSectionSettings = {
  name: string
  contactEmail: string
  contactPhone: string
  contactAddress: string
  contactHours: string
}

type ContactSectionProps = {
  style?: React.CSSProperties
  eyebrow?: string
  title?: string
  description?: string
  detailsEyebrow?: string
  detailsTitle?: string
  detailsDescription?: string
  contactEmail?: string
  contactPhone?: string
  contactAddress?: string
  contactHours?: string
  formEyebrow?: string
  formTitle?: string
  submitLabel?: string
}

function ContactDetail({
  icon,
  label,
  value,
  href,
}: {
  icon: React.ReactNode
  label: string
  value: string
  href?: string
}) {
  if (!value.trim()) return null

  return (
    <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
      <div className="flex items-start gap-4">
        <div className="flex h-11 w-11 items-center justify-center rounded-full bg-primary/10 text-primary">{icon}</div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-muted-foreground">{label}</p>
          {href ? (
            <a href={href} className="mt-2 block whitespace-pre-line text-base font-medium text-foreground transition-colors hover:text-primary">
              {value}
            </a>
          ) : (
            <p className="mt-2 whitespace-pre-line text-base font-medium text-foreground">{value}</p>
          )}
        </div>
      </div>
    </div>
  )
}

export function ContactSection({
  style,
  eyebrow,
  title,
  description,
  detailsEyebrow,
  detailsTitle,
  detailsDescription,
  contactEmail = "",
  contactPhone = "",
  contactAddress = "",
  contactHours = "",
  formEyebrow,
  formTitle,
  submitLabel,
}: ContactSectionProps) {
  const t = useTranslations()
  const resolvedEyebrow = eyebrow || t("contact.eyebrow")
  const resolvedTitle = title || t("contact.title")
  const resolvedDescription = description || t("contact.description")
  const resolvedDetailsEyebrow = detailsEyebrow || t("contact.detailsEyebrow")
  const resolvedDetailsTitle = detailsTitle || t("contact.detailsTitle")
  const resolvedDetailsDescription = detailsDescription || t("contact.detailsDescription")
  const resolvedFormEyebrow = formEyebrow || t("contact.formEyebrow")
  const resolvedFormTitle = formTitle || t("contact.formTitle")
  const resolvedSubmitLabel = submitLabel || t("contact.sendMessage")
  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    subject: "",
    message: "",
  })
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState("")
  const [error, setError] = useState("")

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setLoading(true)
    setError("")
    setMessage("")

    const response = await fetch("/api/contact", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    }).catch(() => null)

    setLoading(false)

    if (!response?.ok) {
      setError(t("contact.sendFailed"))
      return
    }

    setForm({
      name: "",
      email: "",
      phone: "",
      subject: "",
      message: "",
    })
    setMessage(t("contact.sent"))
  }

  return (
    <section className="mx-auto max-w-7xl px-6 py-14 lg:px-8 lg:py-20" style={style}>
      <div className="max-w-3xl">
        <p className="text-xs font-medium uppercase tracking-[0.3em] text-primary">{resolvedEyebrow}</p>
        <h2 className="mt-3 font-serif text-4xl font-bold text-foreground md:text-6xl">{resolvedTitle}</h2>
        <p className="mt-4 max-w-2xl text-base leading-relaxed text-muted-foreground md:text-xl">{resolvedDescription}</p>
      </div>

      <div className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
        <div className="space-y-5">
          <div className="rounded-[28px] border border-border bg-card p-6 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-muted-foreground">{resolvedDetailsEyebrow}</p>
            <h3 className="mt-3 font-serif text-3xl font-semibold text-foreground">{resolvedDetailsTitle}</h3>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{resolvedDetailsDescription}</p>
          </div>

          <ContactDetail icon={<Mail className="h-5 w-5" />} label={t("contact.email")} value={contactEmail} href={contactEmail ? `mailto:${contactEmail}` : undefined} />
          <ContactDetail icon={<Phone className="h-5 w-5" />} label={t("contact.phone")} value={contactPhone} href={contactPhone ? `tel:${contactPhone}` : undefined} />
          <ContactDetail icon={<MapPin className="h-5 w-5" />} label={t("contact.address")} value={contactAddress} />
          <ContactDetail icon={<Clock className="h-5 w-5" />} label={t("contact.openingHours")} value={contactHours} />
        </div>

        <div className="rounded-[28px] border border-border bg-card p-6 shadow-sm lg:p-8">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-muted-foreground">{resolvedFormEyebrow}</p>
          <h3 className="mt-3 font-serif text-3xl font-semibold text-foreground">{resolvedFormTitle}</h3>
          <form className="mt-6 space-y-4" onSubmit={handleSubmit}>
            <div className="grid gap-4 md:grid-cols-2">
              <input
                className="h-12 rounded-xl border border-border bg-background px-4 text-sm"
                placeholder={t("contact.yourName")}
                value={form.name}
                onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                required
              />
              <input
                className="h-12 rounded-xl border border-border bg-background px-4 text-sm"
                type="email"
                placeholder={t("contact.yourEmail")}
                value={form.email}
                onChange={(e) => setForm((prev) => ({ ...prev, email: e.target.value }))}
                required
              />
            </div>
            <div className="grid gap-4 md:grid-cols-[0.72fr_1.28fr]">
              <input
                className="h-12 rounded-xl border border-border bg-background px-4 text-sm"
                placeholder={t("contact.phoneOptional")}
                value={form.phone}
                onChange={(e) => setForm((prev) => ({ ...prev, phone: e.target.value }))}
              />
              <input
                className="h-12 rounded-xl border border-border bg-background px-4 text-sm"
                placeholder={t("contact.subject")}
                value={form.subject}
                onChange={(e) => setForm((prev) => ({ ...prev, subject: e.target.value }))}
                required
              />
            </div>
            <textarea
              className="min-h-44 w-full rounded-[24px] border border-border bg-background px-4 py-4 text-sm"
              placeholder={t("contact.writeMessage")}
              value={form.message}
              onChange={(e) => setForm((prev) => ({ ...prev, message: e.target.value }))}
              required
            />
            {error ? <p className="text-sm text-destructive">{error}</p> : null}
            {message ? <p className="text-sm text-emerald-700">{message}</p> : null}
            <Button type="submit" className="h-12 rounded-full px-8" disabled={loading}>
              {loading ? t("contact.sending") : resolvedSubmitLabel}
            </Button>
          </form>
        </div>
      </div>
    </section>
  )
}
