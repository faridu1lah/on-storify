import Link from "next/link"
import Image from "next/image"
import { Mail, MapPin, Phone, Clock3, Globe2, CreditCard, ShoppingBag, ArrowRight } from "lucide-react"
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav"
import type { CompanySettings } from "@/lib/services/company.service"
import { useTranslations } from "next-intl"

type InfoSection = {
  title: string
  body: string[]
  bullets?: string[]
}

type InfoPageProps = {
  settings: CompanySettings
  eyebrow: string
  title: string
  description: string
  breadcrumbs: { label: string; href?: string }[]
  sections: InfoSection[]
  highlight?: {
    label: string
    value: string
  }[]
  cta?: {
    label: string
    href: string
  }
}

export function InfoPage({
  settings,
  eyebrow,
  title,
  description,
  breadcrumbs,
  sections,
  highlight = [],
  cta,
}: InfoPageProps) {
  const t = useTranslations("infoPage")
  const formatCountry = (code: string) => code === "BE" ? t("belgium") : code === "NL" ? t("netherlands") : code
  const paymentMethodLabel = (method: string) => method === "cod" ? t("cashOnDelivery") : method === "mollie" ? "Mollie" : method
  const contactItems = [
    settings.contactEmail ? { icon: Mail, label: t("email"), value: settings.contactEmail } : null,
    settings.contactPhone ? { icon: Phone, label: t("phone"), value: settings.contactPhone } : null,
    settings.contactAddress ? { icon: MapPin, label: t("address"), value: settings.contactAddress } : null,
    settings.contactHours ? { icon: Clock3, label: t("hours"), value: settings.contactHours } : null,
  ].filter(Boolean) as { icon: typeof Mail; label: string; value: string }[]

  const storeFacts = [
    { icon: Globe2, label: t("deliveryCountries"), value: settings.deliveryCountries.map(formatCountry).join(", ") || t("configuredInAdmin") },
    { icon: CreditCard, label: t("paymentMethods"), value: settings.paymentMethods.map(paymentMethodLabel).join(", ") || t("configuredInAdmin") },
    { icon: ShoppingBag, label: t("cartExperience"), value: settings.cartBehavior === "page" ? t("cartPage") : t("cartDrawer") },
  ]

  const socialEntries = Object.entries(settings.socialLinks).filter(([, value]) => value)

  return (
    <main className="min-h-screen bg-background pt-16">
      <section className="relative overflow-hidden">
        <div
          className="absolute inset-0"
          style={{
            background: `linear-gradient(135deg, ${settings.primaryColor} 0%, ${settings.primaryColor}dd 35%, ${settings.accentColor} 100%)`,
          }}
        />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(255,255,255,0.16),transparent_28%),radial-gradient(circle_at_bottom_right,rgba(255,255,255,0.08),transparent_30%)]" />
        <div className="absolute inset-x-0 bottom-0 h-24 bg-[linear-gradient(180deg,transparent,rgba(250,248,245,0.9))]" />
        <div className="relative mx-auto max-w-7xl px-6 pb-14 pt-20 lg:px-8 lg:pb-20">
          <BreadcrumbNav tone="inverse" items={breadcrumbs} />

          <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1.35fr)_320px] lg:items-start">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.34em] text-white/75">{eyebrow}</p>
              <h1 className="mt-4 max-w-4xl font-serif text-4xl font-bold text-white md:text-6xl">{title}</h1>
              <p className="mt-5 max-w-2xl text-base leading-relaxed text-white/82 md:text-lg">{description}</p>

              <div className="mt-10 flex flex-wrap gap-3">
                {[
                  settings.name,
                  t("currencyStore", { currency: settings.currency }),
                  ...settings.deliveryCountries.slice(0, 2).map((country) => t("shipsTo", { country: formatCountry(country) })),
                ].map((item) => (
                  <span key={item} className="rounded-full border border-white/15 bg-black/10 px-4 py-2 text-xs font-medium uppercase tracking-[0.24em] text-white/90 backdrop-blur-sm">
                    {item}
                  </span>
                ))}
              </div>
            </div>

            <div className="rounded-[1.75rem] border border-white/15 bg-white/10 p-4 backdrop-blur-md">
              <div className="rounded-[1.3rem] bg-[#fffaf6]/96 p-5 shadow-[0_18px_48px_rgba(26,18,16,0.16)]">
                <div className="flex items-center gap-3">
                  {settings.logoUrl ? (
                    <div className="relative h-12 w-12 overflow-hidden rounded-2xl border border-border bg-background">
                      <Image src={settings.logoUrl} alt={settings.name} fill className="object-contain p-2" sizes="48px" />
                    </div>
                  ) : (
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-sm font-semibold text-primary-foreground">
                      {settings.name.slice(0, 1)}
                    </div>
                  )}
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-primary">{t("storeProfile")}</p>
                    <p className="mt-1 text-lg font-semibold text-foreground">{settings.name}</p>
                  </div>
                </div>

                <p className="mt-4 text-sm leading-7 text-muted-foreground">{settings.description}</p>

                <div className="mt-5 space-y-2">
                  {contactItems.slice(0, 2).map((item) => (
                    <div key={item.label} className="flex items-start gap-3 rounded-2xl border border-border bg-background px-4 py-3">
                      <item.icon className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">{item.label}</p>
                        <p className="mt-1 break-words text-sm text-foreground">{item.value}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-6 py-10 lg:px-8 lg:py-14">
        {highlight.length > 0 ? (
          <div className="mb-8 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {highlight.map((item) => (
              <div key={item.label} className="rounded-[1.4rem] border border-border bg-card px-5 py-4 shadow-sm">
                <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-muted-foreground">{item.label}</p>
                <p className="mt-2 font-serif text-xl font-semibold text-foreground">{item.value}</p>
              </div>
            ))}
          </div>
        ) : null}

        <div className="grid gap-8 lg:grid-cols-[minmax(0,1.25fr)_360px]">
          <div className="space-y-6">
            {sections.map((section, index) => (
              <article
                key={section.title}
                className={`overflow-hidden rounded-[1.75rem] border border-border bg-card shadow-sm ${index === 0 ? "shadow-[0_18px_50px_rgba(119,27,52,0.08)]" : ""}`}
              >
                <div className="border-b border-border/80 bg-[linear-gradient(180deg,rgba(243,236,228,0.8),rgba(255,255,255,0.9))] px-6 py-5">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-primary">{settings.name}</p>
                  <h2 className="mt-2 font-serif text-2xl font-bold text-foreground">{section.title}</h2>
                </div>
                <div className="space-y-4 px-6 py-6">
                  {section.body.map((paragraph, paragraphIndex) => (
                    <p key={`${section.title}-${paragraphIndex}`} className="text-[15px] leading-8 text-muted-foreground">
                      {paragraph}
                    </p>
                  ))}
                  {section.bullets && section.bullets.length > 0 ? (
                    <div className="grid gap-3 pt-2">
                      {section.bullets.map((bullet) => (
                        <div key={bullet} className="flex gap-3 rounded-2xl border border-border bg-background px-4 py-3">
                          <div className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full bg-accent" />
                          <p className="text-sm leading-7 text-foreground/80">{bullet}</p>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
              </article>
            ))}
          </div>

          <aside className="space-y-6 lg:sticky lg:top-24 lg:self-start">
            <div className="rounded-[1.75rem] border border-border bg-card p-6 shadow-sm">
              <p className="text-xs font-semibold uppercase tracking-[0.28em] text-primary">{t("storeDetails")}</p>
              <div className="mt-5 space-y-3">
                {storeFacts.map((fact) => (
                  <div key={fact.label} className="rounded-2xl border border-border bg-background px-4 py-4">
                    <div className="flex items-center gap-2 text-foreground">
                      <fact.icon className="h-4 w-4 text-primary" />
                      <span className="text-sm font-semibold">{fact.label}</span>
                    </div>
                    <p className="mt-2 text-sm leading-6 text-muted-foreground">{fact.value}</p>
                  </div>
                ))}
              </div>
            </div>

            {contactItems.length > 0 ? (
              <div className="rounded-[1.75rem] border border-border bg-card p-6 shadow-sm">
                <p className="text-xs font-semibold uppercase tracking-[0.28em] text-primary">{t("contactShop", { shopName: settings.name })}</p>
                <div className="mt-5 space-y-3">
                  {contactItems.map((item) => (
                    <div key={item.label} className="rounded-2xl border border-border bg-background px-4 py-3">
                      <div className="flex items-center gap-2 text-foreground">
                        <item.icon className="h-4 w-4 text-primary" />
                        <span className="text-sm font-semibold">{item.label}</span>
                      </div>
                      <p className="mt-2 whitespace-pre-line text-sm leading-6 text-muted-foreground">{item.value}</p>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {socialEntries.length > 0 ? (
              <div className="rounded-[1.75rem] border border-border bg-card p-6 shadow-sm">
                <p className="text-xs font-semibold uppercase tracking-[0.28em] text-primary">{t("followAlong")}</p>
                <div className="mt-5 flex flex-wrap gap-2">
                  {socialEntries.map(([label, href]) => (
                    <Link
                      key={label}
                      href={href}
                      className="rounded-full border border-border bg-background px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.22em] text-foreground transition-colors hover:border-primary hover:text-primary"
                    >
                      {label}
                    </Link>
                  ))}
                </div>
              </div>
            ) : null}

            {cta ? (
              <div className="rounded-[1.75rem] border border-primary/10 bg-[linear-gradient(180deg,rgba(119,27,52,0.08),rgba(201,169,110,0.08))] p-6 shadow-sm">
                <p className="font-serif text-2xl font-bold text-foreground">{t("needSomething")}</p>
                <p className="mt-3 text-sm leading-7 text-muted-foreground">
                  {t("reachOut", { shopName: settings.name })}
                </p>
                <Link
                  href={cta.href}
                  className="mt-5 inline-flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.22em] text-primary"
                >
                  {cta.label}
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            ) : null}
          </aside>
        </div>
      </section>
    </main>
  )
}
