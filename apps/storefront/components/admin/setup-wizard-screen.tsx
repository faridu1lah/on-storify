"use client"

import type { SetupDraft } from "@/lib/setup-draft"
import { useShopUrl } from "@/components/admin/shop-url-field"
import { setupDestination, setupRateSchema, type SetupRate } from "@/lib/setup-shipping"
import type { AdminShippingRule } from "@/lib/services/shipping-rules.service"
import ShopImage from "next/image"
import { useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { Check, ChevronLeft, ChevronRight, FolderTree, Home, ImageIcon, Plus, Settings2, Store, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { SiteLanguage } from "@/i18n/config"
import { useTranslations } from "next-intl"

type SetupTask = {
  id: string
  label: string
  completed: boolean
}

type SetupHomePage = {
  id: string
  title: string
  slug: string
  heroImage: string
  isHomePage: boolean
}

type SetupSettings = {
  contactEmail:string
  orderNotificationEmail:string
  publicUrl: string
  name: string
  description: string
  currency: "EUR" | "USD"
  defaultLanguage: SiteLanguage
  cartBehavior: "drawer" | "page"
  paymentMethods: ("cod" | "mollie")[]
  deliveryCountries: string[]
  logoImageId: string | null
  logoUrl: string | null
  faviconImageId: string | null
  faviconUrl: string | null
  primaryColor: string
  accentColor: string
  backgroundColor: string
}

type SetupMenuLink = {
  id: string
  label: string
  href: string
}

type SetupFooterSection = {
  id: string
  label: string
  href: string
  links: SetupMenuLink[]
}

type Props = {
  managed:boolean
  draft?:SetupDraft
  shippingRules: AdminShippingRule[]
  initialStatus: {
    wizardCompleted: boolean
    tasks: SetupTask[]
  }
  initialSettings: SetupSettings
  homePages: SetupHomePage[]
  initialHeaderMenuItems: SetupMenuLink[]
  initialFooterSections: SetupFooterSection[]
}

const deliveryCountryOptions = [
  { code: "BE", label: "Belgium" },
  { code: "NL", label: "Netherlands" },
] as const

const steps = [
  { id: "basics", label: "Shop Basics", icon: Store },
  { id: "settings", label: "Shop Settings", icon: Settings2 },
  { id: "home", label: "Homepage", icon: Home },
  { id: "menus", label: "Menus", icon: FolderTree },
] as const

type StepId = (typeof steps)[number]["id"]

function createClientId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

function extractUploadId(url: string): string | null {
  const match = url.match(/^\/api\/uploads\/([0-9a-f-]{36})/i)
  return match?.[1] ?? null
}

const progressRadius = 26
const progressCircumference = 2 * Math.PI * progressRadius

export function SetupWizardScreen({
  managed,draft,
  shippingRules,
  initialStatus,
  initialSettings,
  homePages,
  initialHeaderMenuItems,
  initialFooterSections,
}: Props) {
  const ta = useTranslations("admin")
  const router = useRouter()
  const submitIntentRef = useRef(false)
  const logoInputRef = useRef<HTMLInputElement | null>(null)
  const faviconInputRef = useRef<HTMLInputElement | null>(null)
  const [currentStepIndex, setCurrentStepIndex] = useState(draft?.step??0)
  const shopUrl = useShopUrl(initialSettings.publicUrl)
  const [form, setForm] = useState<SetupDraft["form"]>(draft?.form??{
    contactEmail:initialSettings.contactEmail,
    orderNotificationEmail:initialSettings.orderNotificationEmail,
    name: initialSettings.name,
    description: initialSettings.description,
    currency: initialSettings.currency,
    defaultLanguage: initialSettings.defaultLanguage,
    cartBehavior: initialSettings.cartBehavior,
    paymentMethods: initialSettings.paymentMethods,
    deliveryCountries: initialSettings.deliveryCountries,
    logoImageId: initialSettings.logoImageId,
    logoUrl: initialSettings.logoUrl,
    faviconImageId: initialSettings.faviconImageId,
    faviconUrl: initialSettings.faviconUrl,
    primaryColor: initialSettings.primaryColor,
    accentColor: initialSettings.accentColor,
    backgroundColor: initialSettings.backgroundColor,
    homePageId: homePages.find((page) => page.isHomePage)?.id || homePages[0]?.id || "",
    headerMenuItems:
      initialHeaderMenuItems.length > 0
        ? initialHeaderMenuItems
        : [{ id: createClientId("header-link"), label: "Shop", href: "/shop" }],
    footerSections:
      initialFooterSections.some(section=>section.links.length>0)
        ? initialFooterSections
        : [
            {
              id: createClientId("footer-section"),
              label: "Shop",
              href: "",
              links: [{ id: createClientId("footer-link"), label: "All Products", href: "/shop" }],
            },
          ],
  })
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [message, setMessage] = useState("")

  const currentStep = steps[currentStepIndex]

  const basicsValid =
    Boolean(shopUrl.origin) &&
    form.name.trim().length > 0 &&
    form.description.trim().length > 0 &&
    /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(form.primaryColor) &&
    /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(form.accentColor) &&
    /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(form.backgroundColor)
  const [rates, setRates] = useState<Record<string, { cost: string; max: string }>>(() =>
    draft?.rates??Object.fromEntries(shippingRules.filter(rule => rule.countryCode && rule.isActive && !rule.stateCode)
      .map(rule => [rule.countryCode, { cost: String(rule.cost), max: String(rule.maxTotal ?? "") }]))
  )
  const shippingRates: SetupRate[] = []
  const destinations = form.deliveryCountries.map(country => {
    const { advanced, covered, basic } = setupDestination(shippingRules, country)
    const draft = rates[country] ?? { cost: "", max: "" }
    const useFallback = !basic && covered && !draft.cost && !draft.max
    const parsed = setupRateSchema.safeParse({
      country,
      cost: draft.cost ? Number(draft.cost) : null,
      maxTotal: draft.max ? Number(draft.max) : null,
    })
    if (!advanced && !useFallback && parsed.success) shippingRates.push(parsed.data)
    const valid = advanced ? covered : useFallback || parsed.success
    return { country, advanced, draft, valid, useFallback }
  })
  const settingsValid = (!managed||[form.contactEmail,form.orderNotificationEmail].every(v=>/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v))) && form.paymentMethods.length > 0 && destinations.length > 0 && destinations.every(item => item.valid)
  const homepageValid = Boolean(form.homePageId)
  const menusValid =
    form.headerMenuItems.length > 0 &&
    form.headerMenuItems.every((item) => item.label.trim().length > 0 && item.href.trim().length > 0) &&
    form.footerSections.length > 0 &&
    form.footerSections.every(
      (section) =>
        section.label.trim().length > 0 &&
        section.links.length > 0 &&
        section.links.every((link) => link.label.trim().length > 0 && link.href.trim().length > 0)
    )

  const completedStepCount = [basicsValid, settingsValid, homepageValid, menusValid].filter(Boolean).length
  const allStepsValid = basicsValid && settingsValid && homepageValid && menusValid
  const currentStepNumber = currentStepIndex + 1
  const progressPercent = Math.round((completedStepCount / steps.length) * 100)
  const progressOffset = progressCircumference - (progressPercent / 100) * progressCircumference

  function isStepComplete(stepId: StepId) {
    if (stepId === "basics") return basicsValid
    if (stepId === "settings") return settingsValid
    if (stepId === "home") return homepageValid
    return menusValid
  }

  function currentStepValid() {
    return isStepComplete(currentStep.id)
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!submitIntentRef.current) return
    submitIntentRef.current = false
    if (!allStepsValid || !shopUrl.confirm()) return

    setSaving(true)
    setMessage("")

    const response = await fetch("/api/admin/setup", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...form, contactEmail:form.contactEmail||undefined,orderNotificationEmail:form.orderNotificationEmail||undefined, publicUrl: shopUrl.origin, shippingRates }),
    }).catch(() => null)

    setSaving(false)

    if (!response?.ok) {
      const data = (await response?.json?.().catch(() => null)) as { error?: string } | null
      setMessage(data?.error || "Failed to save setup.")
      return
    }

    router.push(managed?"/admin/publish":"/admin/overview")
    router.refresh()
  }

  async function uploadBrandImage(file: File, kind: "logo" | "favicon") {
    setUploading(true)
    setMessage("")

    const body = new FormData()
    body.append("file", file)
    body.append("name", `${form.name || "shop"}-${kind}`)

    const response = await fetch("/api/admin/uploads", { method: "POST", body }).catch(() => null)
    setUploading(false)

    if (!response?.ok) {
      setMessage(ta(kind === "logo" ? "logoUploadFailed" : "faviconUploadFailed"))
      return
    }

    const data = (await response.json().catch(() => null)) as { url?: string } | null
    if (!data?.url) {
      setMessage(ta(kind === "logo" ? "logoUploadFailed" : "faviconUploadFailed"))
      return
    }

    const uploadId = extractUploadId(data.url)
    if (kind === "logo") {
      setForm((prev) => ({
        ...prev,
        logoUrl: data.url ?? null,
        logoImageId: uploadId,
      }))
      return
    }

    setForm((prev) => ({
      ...prev,
      faviconUrl: data.url ?? null,
      faviconImageId: uploadId,
    }))
  }

  function togglePaymentMethod(method: "cod" | "mollie") {
    setForm((prev) => ({
      ...prev,
      paymentMethods: prev.paymentMethods.includes(method)
        ? prev.paymentMethods.filter((entry) => entry !== method)
        : [...prev.paymentMethods, method],
    }))
  }

  function toggleDeliveryCountry(code: string) {
    setForm((prev) => ({
      ...prev,
      deliveryCountries: prev.deliveryCountries.includes(code)
        ? prev.deliveryCountries.filter((entry) => entry !== code)
        : [...prev.deliveryCountries, code],
    }))
  }

  function updateHeaderItem(index: number, patch: Partial<SetupMenuLink>) {
    setForm((prev) => ({
      ...prev,
      headerMenuItems: prev.headerMenuItems.map((item, itemIndex) => (itemIndex === index ? { ...item, ...patch } : item)),
    }))
  }

  function addHeaderItem() {
    setForm((prev) => ({
      ...prev,
      headerMenuItems: [...prev.headerMenuItems, { id: createClientId("header-link"), label: "", href: "" }],
    }))
  }

  function removeHeaderItem(index: number) {
    setForm((prev) => ({
      ...prev,
      headerMenuItems: prev.headerMenuItems.filter((_, itemIndex) => itemIndex !== index),
    }))
  }

  function updateFooterSection(index: number, patch: Partial<SetupFooterSection>) {
    setForm((prev) => ({
      ...prev,
      footerSections: prev.footerSections.map((section, sectionIndex) => (sectionIndex === index ? { ...section, ...patch } : section)),
    }))
  }

  function addFooterSection() {
    setForm((prev) => ({
      ...prev,
      footerSections: [
        ...prev.footerSections,
        {
          id: createClientId("footer-section"),
          label: "",
          href: "",
          links: [{ id: createClientId("footer-link"), label: "", href: "" }],
        },
      ],
    }))
  }

  function removeFooterSection(index: number) {
    setForm((prev) => ({
      ...prev,
      footerSections: prev.footerSections.filter((_, sectionIndex) => sectionIndex !== index),
    }))
  }

  function updateFooterLink(sectionIndex: number, linkIndex: number, patch: Partial<SetupMenuLink>) {
    setForm((prev) => ({
      ...prev,
      footerSections: prev.footerSections.map((section, currentSectionIndex) => {
        if (currentSectionIndex !== sectionIndex) return section
        return {
          ...section,
          links: section.links.map((link, currentLinkIndex) => (currentLinkIndex === linkIndex ? { ...link, ...patch } : link)),
        }
      }),
    }))
  }

  function addFooterLink(sectionIndex: number) {
    setForm((prev) => ({
      ...prev,
      footerSections: prev.footerSections.map((section, currentSectionIndex) => {
        if (currentSectionIndex !== sectionIndex) return section
        return {
          ...section,
          links: [...section.links, { id: createClientId("footer-link"), label: "", href: "" }],
        }
      }),
    }))
  }

  function removeFooterLink(sectionIndex: number, linkIndex: number) {
    setForm((prev) => ({
      ...prev,
      footerSections: prev.footerSections.map((section, currentSectionIndex) => {
        if (currentSectionIndex !== sectionIndex) return section
        return {
          ...section,
          links: section.links.filter((_, currentLinkIndex) => currentLinkIndex !== linkIndex),
        }
      }),
    }))
  }

  async function saveProgress(step:number){
    if(!managed)return true
    setSaving(true)
    const result=await fetch("/api/admin/setup/draft",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({form,rates,step})}).catch(()=>null)
    setSaving(false)
    setMessage(result?.ok?"":"Opslaan mislukt. Controleer je verbinding.")
    return Boolean(result?.ok)
  }
  async function goNext() {
    if (!currentStepValid() || currentStepIndex === steps.length - 1) return
    if(!await saveProgress(currentStepIndex+1))return
    setCurrentStepIndex((prev) => Math.min(prev + 1, steps.length - 1))
  }

  function goBack() {
    setCurrentStepIndex((prev) => Math.max(prev - 1, 0))
  }

  return (
    <main className="-m-4 min-h-[calc(100vh-4rem)] sm:-m-6 lg:-m-8" style={{ backgroundColor: form.backgroundColor }}>
      <section className="w-full p-4 lg:p-6">
        <form onSubmit={handleSubmit} className="grid gap-6 lg:grid-cols-[68px_minmax(0,1fr)] lg:items-start">
          <aside className="hidden lg:block">
            <div className="sticky top-4">
              <div className="mb-5 flex justify-center">
                <div className="relative h-16 w-16">
                  <svg className="h-16 w-16 -rotate-90" viewBox="0 0 64 64" aria-hidden="true">
                    <circle cx="32" cy="32" r={progressRadius} fill="none" stroke="rgba(0,0,0,0.08)" strokeWidth="4" />
                    <circle
                      cx="32"
                      cy="32"
                      r={progressRadius}
                      fill="none"
                      stroke={form.primaryColor}
                      strokeWidth="4"
                      strokeLinecap="round"
                      strokeDasharray={progressCircumference}
                      strokeDashoffset={progressOffset}
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-sm font-semibold text-foreground">{progressPercent}%</span>
                  </div>
                </div>
              </div>

              <div className="relative flex min-h-[340px] flex-col items-center">
                <div className="absolute left-1/2 top-5 h-[calc(100%-40px)] w-px -translate-x-1/2 opacity-20" style={{ backgroundColor: form.primaryColor }} />
                {steps.map((step, index) => {
                  const isActive = index === currentStepIndex
                  const isComplete = isStepComplete(step.id)
                  return (
                    <button
                      key={step.id}
                      type="button"
                      onClick={() => setCurrentStepIndex(index)}
                      className="relative z-10 flex h-1/4 min-h-[82px] items-start justify-center"
                    >
                      <span
                        className="flex h-8 w-8 items-center justify-center rounded-full border text-sm transition"
                        style={{
                          borderColor: isActive ? form.primaryColor : isComplete ? form.accentColor : "rgba(0,0,0,0.12)",
                          backgroundColor: isActive ? form.primaryColor : "#ffffff",
                          color: isActive ? "#ffffff" : isComplete ? form.primaryColor : "rgba(0,0,0,0.45)",
                        }}
                      >
                        {isComplete && !isActive ? <Check className="h-4 w-4" /> : index + 1}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          </aside>

          <div className="min-w-0">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.28em]" style={{ color: form.primaryColor }}>{ta("setupWizard")}</p>
              <h1 className="mt-2 font-serif text-3xl leading-tight text-foreground lg:text-5xl">
                {currentStepNumber}. {currentStep.label}
              </h1>
              <p className="mt-3 max-w-3xl text-sm leading-6 text-foreground/65">
                Configure your store details, branding, homepage, and navigation in a clean guided flow.
              </p>
              <p className="mt-3 text-sm text-foreground/65">{completedStepCount} of {steps.length} steps ready</p>
            </div>

            <div className="mt-8 space-y-8">
              {currentStep.id === "basics" ? (
                <section className="space-y-5">
                  <div className="grid gap-4">
                    <div className="space-y-2">
                      <label className="text-xs font-medium uppercase tracking-[0.22em] text-muted-foreground">{ta("shopName")}</label>
                      <input
                        className="h-12 w-full rounded-none border bg-white px-4 text-sm shadow-[0_1px_0_rgba(0,0,0,0.02)]"
                        style={{ borderColor: `${form.accentColor}55` }}
                        value={form.name}
                        onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
                      />
                    </div>
                    {managed?<p>Winkeladres · {shopUrl.origin}</p>:shopUrl.field}
                    <div className="space-y-2">
                      <label className="text-xs font-medium uppercase tracking-[0.22em] text-muted-foreground">{ta("description")}</label>
                      <textarea
                        className="min-h-32 w-full rounded-none border bg-white px-4 py-3 text-sm shadow-[0_1px_0_rgba(0,0,0,0.02)]"
                        style={{ borderColor: `${form.accentColor}55` }}
                        value={form.description}
                        onChange={(event) => setForm((prev) => ({ ...prev, description: event.target.value }))}
                      />
                    </div>
                    <div className="rounded-[28px] border bg-[#fffdf9] p-5" style={{ borderColor: `${form.accentColor}33` }}>
                      <div>
                        <p className="text-sm font-medium text-foreground">{ta("branding")}</p>
                        <p className="text-xs text-muted-foreground">{ta("brandingHelp")}</p>
                      </div>

                      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(220px,1.4fr)_minmax(220px,1.4fr)_repeat(3,minmax(92px,0.7fr))]">
                        <div className="space-y-2">
                          <label className="text-sm text-foreground">{ta("logo")}</label>
                          <button
                            type="button"
                            onClick={() => logoInputRef.current?.click()}
                            className="flex h-24 w-full items-center justify-center overflow-hidden border border-dashed bg-white px-4 text-sm text-foreground/65 transition hover:opacity-90"
                            style={{ borderColor: `${form.accentColor}40` }}
                            aria-label={ta("uploadLogo")}
                          >
                            {form.logoUrl ? (
                              <ShopImage unoptimized width={480} height={480} src={form.logoUrl} alt="Shop logo preview" className="h-full w-full object-contain py-3" />
                            ) : (
                              <span>{ta("clickToUploadLogo")}</span>
                            )}
                          </button>
                          <input
                            ref={logoInputRef}
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(event) => {
                              const file = event.target.files?.[0]
                              if (file) void uploadBrandImage(file, "logo")
                              event.currentTarget.value = ""
                            }}
                          />
                        </div>

                        <div className="space-y-2">
                          <label className="text-sm text-foreground">{ta("favicon")}</label>
                          <button
                            type="button"
                            onClick={() => faviconInputRef.current?.click()}
                            className="flex h-24 w-full items-center justify-center overflow-hidden border border-dashed bg-white px-4 text-sm text-foreground/65 transition hover:opacity-90"
                            style={{ borderColor: `${form.accentColor}40` }}
                            aria-label={ta("uploadFavicon")}
                          >
                            {form.faviconUrl ? (
                              <ShopImage unoptimized width={480} height={480} src={form.faviconUrl} alt="Favicon preview" className="h-full w-full object-contain py-4" />
                            ) : (
                              <span>{ta("clickToUploadFavicon")}</span>
                            )}
                          </button>
                          <input
                            ref={faviconInputRef}
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(event) => {
                              const file = event.target.files?.[0]
                              if (file) void uploadBrandImage(file, "favicon")
                              event.currentTarget.value = ""
                            }}
                          />
                        </div>

                        <div className="space-y-2">
                          <label className="text-sm text-foreground">{ta("primary")}</label>
                          <label
                            className="relative block h-12 w-full cursor-pointer overflow-hidden border bg-white"
                            style={{ borderColor: `${form.accentColor}40` }}
                          >
                            <input
                              type="color"
                              className="absolute inset-0 opacity-0"
                              value={form.primaryColor}
                              onChange={(event) => setForm((prev) => ({ ...prev, primaryColor: event.target.value }))}
                              aria-label={ta("primaryColor")}
                            />
                            <span className="absolute inset-[6px] border border-black/10" style={{ backgroundColor: form.primaryColor }} />
                          </label>
                        </div>

                        <div className="space-y-2">
                          <label className="text-sm text-foreground">{ta("accent")}</label>
                          <label
                            className="relative block h-12 w-full cursor-pointer overflow-hidden border bg-white"
                            style={{ borderColor: `${form.accentColor}40` }}
                          >
                            <input
                              type="color"
                              className="absolute inset-0 opacity-0"
                              value={form.accentColor}
                              onChange={(event) => setForm((prev) => ({ ...prev, accentColor: event.target.value }))}
                              aria-label={ta("accentColor")}
                            />
                            <span className="absolute inset-[6px] border border-black/10" style={{ backgroundColor: form.accentColor }} />
                          </label>
                        </div>

                        <div className="space-y-2">
                          <label className="text-sm text-foreground">{ta("background")}</label>
                          <label
                            className="relative block h-12 w-full cursor-pointer overflow-hidden border bg-white"
                            style={{ borderColor: `${form.accentColor}40` }}
                          >
                            <input
                              type="color"
                              className="absolute inset-0 opacity-0"
                              value={form.backgroundColor}
                              onChange={(event) => setForm((prev) => ({ ...prev, backgroundColor: event.target.value }))}
                              aria-label={ta("backgroundColor")}
                            />
                            <span className="absolute inset-[6px] border border-black/10" style={{ backgroundColor: form.backgroundColor }} />
                          </label>
                        </div>
                      </div>
                    </div>
                  </div>
                </section>
              ) : null}

              {currentStep.id === "settings" ? (
                <section className="space-y-6">
                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="space-y-2">
                      <label className="text-xs font-medium uppercase tracking-[0.22em] text-muted-foreground">{ta("currency")}</label>
                      <select
                        className="h-12 w-full rounded-none border bg-white px-4 text-sm"
                        style={{ borderColor: `${form.accentColor}55` }}
                        value={form.currency}
                        onChange={(event) => setForm((prev) => ({ ...prev, currency: event.target.value as "EUR" | "USD" }))}
                      >
                        <option value="EUR">EUR</option>
                        <option value="USD">USD</option>
                      </select>
                    </div>
                    <div className="space-y-2">
                      <label className="grid gap-2">Taal<select value={form.defaultLanguage} className="h-12 border bg-white px-4" onChange={event=>setForm({...form,defaultLanguage:event.target.value as SiteLanguage})}><option value="nl">Nederlands</option><option value="en">English</option></select></label>
                      <label className="text-xs font-medium uppercase tracking-[0.22em] text-muted-foreground">{ta("cartBehavior")}</label>
                      <select
                        className="h-12 w-full rounded-none border bg-white px-4 text-sm"
                        style={{ borderColor: `${form.accentColor}55` }}
                        value={form.cartBehavior}
                        onChange={(event) => setForm((prev) => ({ ...prev, cartBehavior: event.target.value as "drawer" | "page" }))}
                      >
                        <option value="drawer">{ta("drawer")}</option>
                        <option value="page">{ta("page")}</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid gap-6 lg:grid-cols-2">
                    <div>
                      <p className="text-xs font-medium uppercase tracking-[0.22em] text-muted-foreground">{ta("paymentMethods")}</p>
                      <div className="mt-3 space-y-2">
                        {[
                          { value: "cod" as const, label: "Cash on delivery" },
                          { value: "mollie" as const, label: "Mollie" },
                        ].map((method) => (
                          <label key={method.value} className="flex items-center gap-3 rounded-[20px] border bg-white px-4 py-3 text-sm" style={{ borderColor: `${form.accentColor}33` }}>
                            <input
                              type="checkbox"
                              checked={form.paymentMethods.includes(method.value)}
                              onChange={() => togglePaymentMethod(method.value)}
                            />
                            {method.label}
                          </label>
                        ))}
                      </div>
                    </div>

                    <div>
                      <p className="text-xs font-medium uppercase tracking-[0.22em] text-muted-foreground">{ta("deliveryCountries")}</p>
                      <div className="mt-3 space-y-2">
                        {deliveryCountryOptions.map((country) => (
                          <label key={country.code} className="flex items-center gap-3 rounded-[20px] border bg-white px-4 py-3 text-sm" style={{ borderColor: `${form.accentColor}33` }}>
                            <input
                              type="checkbox"
                              checked={form.deliveryCountries.includes(country.code)}
                              onChange={() => toggleDeliveryCountry(country.code)}
                            />
                            {country.label}
                          </label>
                        ))}
                      </div>
                    </div>
                  </div>
                  {destinations.length > 0 && (
                    <div className="space-y-3">
                      <h3 className="text-xs font-medium uppercase tracking-[0.22em] text-muted-foreground">{ta("shipping")}</h3>
                      <p className="text-sm text-muted-foreground">{ta("setupShippingHelp")}</p>
                      {destinations.map(({ country, advanced, draft, valid, useFallback }) => (
                        <fieldset key={country} className="rounded-2xl border bg-white p-4" style={{ borderColor: form.accentColor }}>
                          <legend className="px-2 text-sm font-medium">{deliveryCountryOptions.find(item => item.code === country)?.label ?? country}</legend>
                          {advanced ? (
                            <a className="text-sm underline" href="/admin/shipping" target="_blank" rel="noreferrer">{ta("setupShippingAdvanced")}</a>
                          ) : (
                            <div className="grid gap-3 sm:grid-cols-2">
                              {(["cost", "max"] as const).map(field => (
                                <label key={field} className="grid gap-1 text-sm">
                                  {field === "cost" ? ta("shippingCostCurrency", { currency: form.currency }) : ta("setupShippingMax", { currency: form.currency })}
                                  <input type="number" inputMode="decimal" min="0" max="99999999.99" step="0.01"
                                    className="h-10 w-full rounded-lg border px-3" value={draft[field]}
                                    onChange={event => {
                                      const value = event.target.value
                                      setRates(prev => ({ ...prev, [country]: { ...draft, [field]: value } }))
                                    }} />
                                </label>
                              ))}
                            </div>
                          )}
                          {useFallback && !advanced && <p className="mt-2 text-xs">{ta("setupShippingFallback")}</p>}
                          {!valid && <p className="mt-2 text-xs text-destructive">{ta("setupShippingRequired")}</p>}
                        </fieldset>
                      ))}
                    </div>
                  )}
                </section>
              ) : null}

              {currentStep.id==="settings"&&managed&&<section className="grid gap-4 md:grid-cols-2">
              <label>Contactadres<input type="email" value={form.contactEmail} onChange={e=>setForm({...form,contactEmail:e.target.value})} className="block h-12 w-full border bg-white px-4"/></label>
              <label>Bestelmeldingen<input type="email" value={form.orderNotificationEmail} onChange={e=>setForm({...form,orderNotificationEmail:e.target.value})} className="block h-12 w-full border bg-white px-4"/></label>
              </section>}
              {currentStep.id === "home" ? (
                <section className="space-y-6">
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
                    {homePages.map((page) => (
                      <button
                        key={page.id}
                        type="button"
                        onClick={() => setForm((prev) => ({ ...prev, homePageId: page.id }))}
                        className="overflow-hidden rounded-2xl border bg-white text-left transition"
                        style={{
                          borderColor: form.homePageId === page.id ? form.primaryColor : `${form.accentColor}33`,
                          backgroundColor: form.homePageId === page.id ? `${form.primaryColor}0d` : "#ffffff",
                        }}
                      >
                        <div className="aspect-[16/8] bg-[#f5ede5]">
                          {page.heroImage ? (
                            <ShopImage unoptimized width={480} height={480} src={page.heroImage} alt={page.title} className="h-full w-full object-cover" />
                          ) : (
                            <div className="flex h-full items-center justify-center text-xs uppercase tracking-[0.22em] text-muted-foreground">
                              {page.isHomePage ? ta("currentHomepage") : ta("availablePage")}
                            </div>
                          )}
                        </div>
                        <div className="p-3.5">
                          <p className="text-sm font-medium text-foreground">{page.title}</p>
                          <p className="mt-1 text-xs uppercase tracking-[0.18em] text-muted-foreground">/{page.slug}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                </section>
              ) : null}

              {currentStep.id === "menus" ? (
                <section className="space-y-8">
                  <div className="rounded-[28px] border bg-[#fffdf9] p-5" style={{ borderColor: `${form.accentColor}33` }}>
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <h3 className="text-sm font-semibold text-foreground">{ta("headerNavigation")}</h3>
                        <p className="mt-1 text-sm text-muted-foreground">{ta("headerNavigationHelp")}</p>
                      </div>
                      <Button type="button" variant="outline" onClick={addHeaderItem}>
                        <Plus className="mr-2 h-4 w-4" />
                        Add Link
                      </Button>
                    </div>
                    <div className="mt-4 space-y-3">
                      {form.headerMenuItems.map((item, index) => (
                        <div key={item.id} className="grid gap-3 rounded-[22px] border bg-white p-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]" style={{ borderColor: `${form.accentColor}33` }}>
                          <input
                            className="h-11 rounded-2xl border bg-[#fcf8f3] px-4 text-sm"
                            style={{ borderColor: `${form.accentColor}40` }}
                            placeholder={ta("label")}
                            value={item.label}
                            onChange={(event) => updateHeaderItem(index, { label: event.target.value })}
                          />
                          <input
                            className="h-11 rounded-2xl border bg-[#fcf8f3] px-4 text-sm"
                            style={{ borderColor: `${form.accentColor}40` }}
                            placeholder="/shop"
                            value={item.href}
                            onChange={(event) => updateHeaderItem(index, { href: event.target.value })}
                          />
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => removeHeaderItem(index)}
                            disabled={form.headerMenuItems.length <= 1}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-[28px] border bg-[#fffdf9] p-5" style={{ borderColor: `${form.accentColor}33` }}>
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <h3 className="text-sm font-semibold text-foreground">{ta("footerNavigation")}</h3>
                        <p className="mt-1 text-sm text-muted-foreground">{ta("footerNavigationHelp")}</p>
                      </div>
                      <Button type="button" variant="outline" onClick={addFooterSection}>
                        <Plus className="mr-2 h-4 w-4" />
                        Add Section
                      </Button>
                    </div>

                    <div className="mt-4 space-y-5">
                      {form.footerSections.map((section, sectionIndex) => (
                        <div key={section.id} className="rounded-[24px] border bg-white p-5" style={{ borderColor: `${form.accentColor}33` }}>
                          <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
                            <input
                              className="h-11 rounded-2xl border bg-[#fcf8f3] px-4 text-sm"
                              style={{ borderColor: `${form.accentColor}40` }}
                              placeholder={ta("sectionTitle")}
                              value={section.label}
                              onChange={(event) => updateFooterSection(sectionIndex, { label: event.target.value })}
                            />
                            <input
                              className="h-11 rounded-2xl border bg-[#fcf8f3] px-4 text-sm"
                              style={{ borderColor: `${form.accentColor}40` }}
                              placeholder={ta("optionalSectionUrl")}
                              value={section.href}
                              onChange={(event) => updateFooterSection(sectionIndex, { href: event.target.value })}
                            />
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => removeFooterSection(sectionIndex)}
                              disabled={form.footerSections.length <= 1}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>

                          <div className="mt-4 space-y-3">
                            {section.links.map((link, linkIndex) => (
                              <div key={link.id} className="grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
                                <input
                                  className="h-11 rounded-2xl border bg-[#fcf8f3] px-4 text-sm"
                                  style={{ borderColor: `${form.accentColor}40` }}
                                  placeholder={ta("linkLabel")}
                                  value={link.label}
                                  onChange={(event) => updateFooterLink(sectionIndex, linkIndex, { label: event.target.value })}
                                />
                                <input
                                  className="h-11 rounded-2xl border bg-[#fcf8f3] px-4 text-sm"
                                  style={{ borderColor: `${form.accentColor}40` }}
                                  placeholder="/contact"
                                  value={link.href}
                                  onChange={(event) => updateFooterLink(sectionIndex, linkIndex, { href: event.target.value })}
                                />
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => removeFooterLink(sectionIndex, linkIndex)}
                                  disabled={section.links.length <= 1}
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </div>
                            ))}
                          </div>

                          <div className="mt-4">
                            <Button type="button" variant="outline" onClick={() => addFooterLink(sectionIndex)}>
                              <Plus className="mr-2 h-4 w-4" />
                              Add Footer Link
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </section>
              ) : null}

              {managed&&<Button type="button" className="mt-5" variant="outline" disabled={saving||uploading} onClick={async()=>{if(await saveProgress(currentStepIndex))setMessage("Voortgang opgeslagen.")}}>Tussentijds opslaan</Button>}
              {message ? <p className="mt-6 text-sm text-destructive">{message}</p> : null}

              <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
                <Button type="button" variant="ghost" onClick={goBack} disabled={currentStepIndex === 0 || saving || uploading} className="px-0 text-[#7b6a5d] hover:bg-transparent hover:text-foreground">
                  <ChevronLeft className="mr-2 h-4 w-4" />
                  Back
                </Button>

                <div className="flex flex-wrap items-center gap-3">
                  {currentStepIndex < steps.length - 1 ? (
                    <Button type="button" onClick={goNext} disabled={!currentStepValid() || saving || uploading} className="rounded-2xl px-8 py-6 text-base text-white" style={{ backgroundColor: form.primaryColor }}>
                      {ta("next")}
                      <ChevronRight className="ml-2 h-4 w-4" />
                    </Button>
                  ) : (
                    <Button
                      type="submit"
                      onClick={() => {
                        submitIntentRef.current = true
                      }}
                      disabled={!allStepsValid || saving || uploading}
                      className="rounded-2xl px-8 py-6 text-base text-white"
                      style={{ backgroundColor: form.primaryColor }}
                    >
                      {saving ? ta("saving") : managed?"Naar publicatiecontrole":initialStatus.wizardCompleted ? ta("saveChanges") : ta("completeSetup")}
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </form>
      </section>
    </main>
  )
}
