"use client"

import { ConnectionCard } from "./connection-card"
import type { PublicConnection } from "@/lib/services/connections.service"
import { useEffect, useState } from "react"
import { BarChart3, Code2, Pencil, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { useTranslations } from "next-intl"
import type { FooterScriptSettings, GoogleAnalyticsSettings } from "@/lib/services/integrations.service"

type Provider = "" | "google_analytics" | "custom_footer_script"

export function AdminAddOnsScreen({ initialGoogleAnalytics, initialFooterScript, connections, writable, webhook }: { connections: Record<"mollie" | "smtp", PublicConnection | null>; writable: boolean; webhook: string; initialGoogleAnalytics: GoogleAnalyticsSettings; initialFooterScript: FooterScriptSettings[] }) {
  const ta = useTranslations("admin")
  const [google, setGoogle] = useState(initialGoogleAnalytics)
  const [footerScripts, setFooterScripts] = useState(initialFooterScript)
  const [googleDraft, setGoogleDraft] = useState(initialGoogleAnalytics)
  const [footerDraft, setFooterDraft] = useState<FooterScriptSettings>({ id: "", installed: false, enabled: true, name: "", script: "" })
  const [provider, setProvider] = useState<Provider>("")
  const [editing, setEditing] = useState(false)
  const [formOpen, setFormOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<{ provider: Exclude<Provider, "">; id?: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")

  function openAdd() {
    setEditing(false)
    setProvider("")
    setGoogleDraft({ installed: false, enabled: true, measurementId: "" })
    setFooterDraft({ id: "", installed: false, enabled: true, name: "", script: "" })
    setError("")
    setFormOpen(true)
  }

  function openEdit(target: Exclude<Provider, "">, footerScript?: FooterScriptSettings) {
    setEditing(true)
    setProvider(target)
    setGoogleDraft(google)
    if (footerScript) setFooterDraft(footerScript)
    setError("")
    setFormOpen(true)
  }

  useEffect(() => {
    const handler = () => openAdd()
    window.addEventListener("admin:create", handler)
    return () => window.removeEventListener("admin:create", handler)
  }, [])

  async function save(target: Exclude<Provider, "">, closeForm = false, overrideEnabled?: boolean, overrideSettings?: GoogleAnalyticsSettings | FooterScriptSettings) {
    const isGoogle = target === "google_analytics"
    const current = overrideSettings ?? (isGoogle ? googleDraft : footerDraft)
    const payload = overrideEnabled === undefined ? current : { ...current, enabled: overrideEnabled }
    setBusy(true)
    setError("")
    const response = await fetch(`/api/admin/add-ons/${isGoogle ? "google-analytics" : "custom-footer-script"}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
    const data = (await response.json().catch(() => null)) as { error?: string; settings?: GoogleAnalyticsSettings | FooterScriptSettings } | null
    setBusy(false)
    if (!response.ok || !data?.settings) {
      setError(data?.error || ta("unableToSaveSettings"))
      return false
    }
    if (isGoogle) setGoogle(data.settings as GoogleAnalyticsSettings)
    else {
      const saved = data.settings as FooterScriptSettings
      setFooterScripts((items) => items.some((item) => item.id === saved.id) ? items.map((item) => item.id === saved.id ? saved : item) : [...items, saved])
      setFooterDraft(saved)
    }
    if (closeForm) setFormOpen(false)
    return true
  }

  async function toggle(target: Exclude<Provider, "">, enabled: boolean, footerScript?: FooterScriptSettings) {
    if (target === "google_analytics") {
      const previous = google
      const next = { ...google, enabled }
      setGoogle(next)
      setGoogleDraft(next)
      if (!(await save(target, false, enabled, next))) setGoogle(previous)
    } else {
      if (!footerScript) return
      const previous = footerScript
      const next = { ...footerScript, enabled }
      setFooterScripts((items) => items.map((item) => item.id === next.id ? next : item))
      setFooterDraft(next)
      if (!(await save(target, false, enabled, next))) setFooterScripts((items) => items.map((item) => item.id === previous.id ? previous : item))
    }
  }

  async function remove() {
    if (!deleteTarget) return
    const target = deleteTarget.provider
    setBusy(true)
    const query = target === "custom_footer_script" ? `?id=${encodeURIComponent(deleteTarget.id || "")}` : ""
    const response = await fetch(`/api/admin/add-ons/${target === "google_analytics" ? "google-analytics" : "custom-footer-script"}${query}`, { method: "DELETE" })
    setBusy(false)
    setDeleteTarget(null)
    if (!response.ok) {
      const data = (await response.json().catch(() => null)) as { error?: string } | null
      setError(data?.error || ta("unableToDeleteAddOn"))
      return
    }
    if (target === "google_analytics") setGoogle({ installed: false, enabled: false, measurementId: "" })
    else setFooterScripts((items) => items.filter((item) => item.id !== deleteTarget.id))
  }

  const [connection, setConnection] = useState<"smtp" | "mollie" | null>(null)

  return (
    <div className="-m-4 min-h-[calc(100%+2rem)] bg-card p-3 sm:-m-6 sm:min-h-[calc(100%+3rem)] sm:p-4 lg:-m-8 lg:min-h-[calc(100%+4rem)] lg:p-5">
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {(["mollie", "smtp"] as const).map(key => (
            <ConnectionCard key={key} provider={key} initial={connections[key]} webhook={webhook}
              writable={writable} open={connection === key} onOpenChange={open => setConnection(open ? key : null)} />
          ))}
          {google.installed ? (
            <AddOnCard icon={<BarChart3 className="size-5" />} title="Google Analytics" description={ta("measureStorefrontVisitsAndCustomerActivityWithGoogleAnalytics4")} detail={google.measurementId} enabled={google.enabled} busy={busy} onToggle={(enabled) => void toggle("google_analytics", enabled)} onEdit={() => openEdit("google_analytics")} onDelete={() => setDeleteTarget({ provider: "google_analytics" })} ta={ta} />
          ) : null}
          {footerScripts.map((item) => (
            <AddOnCard key={item.id} icon={<Code2 className="size-5" />} title={item.name} description={ta("customScriptLoadedAtTheEndOfStorefrontPages")} detail={ta("footerScript")} enabled={item.enabled} busy={busy} onToggle={(enabled) => void toggle("custom_footer_script", enabled, item)} onEdit={() => openEdit("custom_footer_script", item)} onDelete={() => setDeleteTarget({ provider: "custom_footer_script", id: item.id })} ta={ta} />
          ))}
        </div>
      {error && !formOpen ? <p className="mt-4 text-sm text-destructive">{error}</p> : null}

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader><DialogTitle>{editing ? ta("editAddOn") : ta("addAddOn")}</DialogTitle><DialogDescription>{editing ? ta("updateTheConnectionDetailsForThisAddOn") : ta("chooseAServiceThenEnterItsConnectionDetails")}</DialogDescription></DialogHeader>
          {!editing ? (
            <div className="space-y-1.5"><label className="text-sm font-medium">{ta("addOnType")}</label><Select value={provider} onValueChange={value => {
              if (value === "smtp" || value === "mollie") {
                setFormOpen(false)
                setConnection(value)
              } else setProvider(value as Provider)
            }}><SelectTrigger className="w-full"><SelectValue placeholder={ta("selectAnAddOn")} /></SelectTrigger><SelectContent><SelectItem value="mollie">Mollie Payments</SelectItem><SelectItem value="smtp">SMTP</SelectItem><SelectItem value="google_analytics" disabled={google.installed}>Google Analytics{google.installed ? ` (${ta("added")})` : ""}</SelectItem><SelectItem value="custom_footer_script">{ta("customFooterScript")}</SelectItem></SelectContent></Select></div>
          ) : null}
          {provider ? (
            <div className="space-y-4 rounded-lg border p-4">
              <div className="flex items-center justify-between gap-4"><div><p className="text-sm font-medium">{ta("activateAddOn")}</p><p className="text-xs text-muted-foreground">{ta("startRunningAfterThisAddOnIsSaved")}</p></div><Switch checked={provider === "google_analytics" ? googleDraft.enabled : footerDraft.enabled} onCheckedChange={(enabled) => provider === "google_analytics" ? setGoogleDraft((value) => ({ ...value, enabled })) : setFooterDraft((value) => ({ ...value, enabled }))} /></div>
              {provider === "google_analytics" ? (
                <div className="space-y-1.5"><label htmlFor="google-measurement-id" className="text-sm font-medium">{ta("measurementId")}</label><input id="google-measurement-id" value={googleDraft.measurementId} onChange={(event) => setGoogleDraft((value) => ({ ...value, measurementId: event.target.value.toUpperCase() }))} placeholder="G-XXXXXXXXXX" autoComplete="off" spellCheck={false} className="h-10 w-full rounded-md border bg-background px-3 font-mono text-sm uppercase outline-none focus:border-ring focus:ring-2 focus:ring-ring/30" /><p className="text-xs text-muted-foreground">{ta("findThisInGoogleAnalyticsUnderAdminDataStreamsWeb")}</p></div>
              ) : (
                <><div className="space-y-1.5"><label htmlFor="footer-script-name" className="text-sm font-medium">{ta("name")}</label><input id="footer-script-name" value={footerDraft.name} onChange={(event) => setFooterDraft((value) => ({ ...value, name: event.target.value }))} placeholder={ta("chatWidget")} className="h-10 w-full rounded-md border bg-background px-3 text-sm outline-none focus:border-ring focus:ring-2 focus:ring-ring/30" /></div><div className="space-y-1.5"><label htmlFor="footer-script-code" className="text-sm font-medium">{ta("scriptCode")}</label><textarea id="footer-script-code" value={footerDraft.script} onChange={(event) => setFooterDraft((value) => ({ ...value, script: event.target.value }))} placeholder={'<script src="https://example.com/widget.js"></script>'} spellCheck={false} className="min-h-48 w-full resize-y rounded-md border bg-slate-950 p-3 font-mono text-xs text-slate-100 outline-none focus:border-ring focus:ring-2 focus:ring-ring/30" /><p className="text-xs text-muted-foreground">{ta("standardHtmlScriptTagsAndNextJsScriptSnippetsAreSupported")}</p><p className="text-xs text-amber-700 dark:text-amber-400">{ta("onlyPasteCodeFromASourceYouTrustThisCodeCanAccessYourStorefront")}</p></div></>
              )}
            </div>
          ) : null}
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
          <DialogFooter><Button variant="outline" onClick={() => setFormOpen(false)}>{ta("cancel")}</Button><Button onClick={() => provider && void save(provider, true)} disabled={busy || !provider}>{busy ? ta("saving") : editing ? ta("saveChanges") : ta("addAddOn")}</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={Boolean(deleteTarget)} onOpenChange={(open) => { if (!open) setDeleteTarget(null) }}>
        <AlertDialogContent><AlertDialogHeader><AlertDialogTitle>{ta("deleteAddOn")}</AlertDialogTitle><AlertDialogDescription>{ta("thisRemovesItsSavedConfigurationAndStopsItOnTheStorefront")}</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>{ta("cancel")}</AlertDialogCancel><AlertDialogAction onClick={() => void remove()} className="bg-destructive text-white hover:bg-destructive/90">{ta("delete")}</AlertDialogAction></AlertDialogFooter></AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function AddOnCard({ icon, title, description, detail, enabled, busy, onToggle, onEdit, onDelete, ta }: { icon: React.ReactNode; title: string; description: string; detail: string; enabled: boolean; busy: boolean; onToggle: (enabled: boolean) => void; onEdit: () => void; onDelete: () => void; ta: (key: "active" | "inactive" | "activate" | "edit" | "delete") => string }) {
  return <article className="flex min-h-56 flex-col rounded-xl border bg-background p-5 shadow-sm"><div className="flex items-start justify-between gap-3"><span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">{icon}</span><div className="flex items-center gap-2"><span className="text-xs font-medium text-muted-foreground">{enabled ? ta("active") : ta("inactive")}</span><Switch checked={enabled} onCheckedChange={onToggle} disabled={busy} aria-label={`${ta("activate")} ${title}`} /></div></div><div className="mt-4"><h2 className="font-semibold">{title}</h2><p className="mt-1 text-sm leading-5 text-muted-foreground">{description}</p></div><p className="mt-4 truncate rounded-md bg-muted px-3 py-2 font-mono text-sm">{detail}</p><div className="mt-auto flex justify-end gap-2 pt-5"><Button variant="outline" size="sm" onClick={onEdit}><Pencil className="size-4" />{ta("edit")}</Button><Button variant="outline" size="sm" className="text-destructive hover:text-destructive" onClick={onDelete}><Trash2 className="size-4" />{ta("delete")}</Button></div></article>
}
