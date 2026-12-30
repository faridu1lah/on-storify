"use client"

import { useState } from "react"
import { CreditCard, Mail, Settings2, Trash2 } from "lucide-react"
import { useTranslations } from "next-intl"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import type { PublicConnection } from "@/lib/services/connections.service"

type Props = {
  provider: PublicConnection["provider"]
  initial: PublicConnection | null
  webhook: string
  writable: boolean
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function ConnectionCard({ provider, initial, webhook, writable, open, onOpenChange }: Props) {
  const t = useTranslations("connections")
  const ta = useTranslations("admin")
  const [config, setConfig] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState("")
  const [tested, setTested] = useState(false)
  const mollie = config?.provider === "mollie" ? config : null
  const smtp = config?.provider === "smtp" ? config : null
  const isMail = provider === "smtp"
  const title = isMail ? "SMTP" : "Mollie Payments"
  const Icon = isMail ? Mail : CreditCard

  async function submit(action: "save" | "delete" | "test", form?: FormData) {
    if (busy || (action === "delete" && !window.confirm(t(config?.hasFallback ? "restore" : "remove", { title })))) return
    setBusy(true)
    setMessage("")
    setTested(false)
    try {
      const fields = form ? {
        ...Object.fromEntries(form), enabled: form.has("enabled"),
        ...(isMail ? { port: Number(form.get("port")), secure: form.get("security") === "tls" } : {}),
      } : {}
      const response = await fetch("/api/admin/add-ons/connections", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, provider, ...fields }),
      })
      if (!response.ok) {
        setMessage(response.status === 429 ? t("slow") : response.status === 400 ? t("invalid") : t("failed"))
        return
      }
      if (action === "test") {
        setTested(true)
        setMessage(isMail ? t("sent") : t("connected"))
      } else {
        setConfig((await response.json()).config)
        onOpenChange(false)
      }
    } catch {
      setMessage(t("failed"))
    } finally {
      setBusy(false)
    }
  }

  const feedback = <p role="status" className={`text-xs ${tested ? "text-emerald-700" : "text-destructive"}`}>{message}</p>
  const select = "mt-1 h-9 w-full rounded-md border bg-background px-2 text-sm"
  return (
    <article className="flex min-h-56 flex-col rounded-xl border bg-background p-5 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <span className="flex size-11 items-center justify-center rounded-lg bg-primary/10 text-primary"><Icon className="size-5" /></span>
        <span className="flex items-center gap-2 text-xs font-medium">
          <span className={`size-2 rounded-full ${config?.enabled ? "bg-emerald-500" : "bg-muted-foreground/50"}`} />
          {config?.fromEnv && ".env · "}{config ? ta(config.enabled ? "active" : "inactive") : t("missing")}
        </span>
      </div>
      <h2 className="mt-4 font-semibold">{title}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{isMail ? t("mailHint") : t("payHint")}</p>
      <div className="my-4 truncate rounded-md bg-muted px-3 py-2 text-sm">
        {smtp ? smtp.fromAddress : mollie ? (mollie.mode === "test" ? t("sandbox") : "Live") : t("setup")}
      </div>
      {!open && feedback}
      {writable && <div className="mt-auto flex flex-wrap items-center justify-end gap-2 pt-3">
        {config && <Button size="sm" variant="outline" disabled={busy} onClick={() => void submit("test")}>
          {busy ? "…" : isMail ? t("send") : t("test")}
        </Button>}
        <Button size="sm" variant="outline" disabled={busy} onClick={() => { setMessage(""); onOpenChange(true) }}>
          <Settings2 className="size-4" />{t("configure")}
        </Button>
      </div>}
      <Dialog open={open && writable} onOpenChange={value => { if (!busy) { setMessage(""); onOpenChange(value) } }}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{isMail ? t("mailHelp") : t("payHelp")}</DialogDescription>
          </DialogHeader>
          <form className="grid gap-4 text-sm" onSubmit={event => {
            event.preventDefault()
            void submit("save", new FormData(event.currentTarget))
          }}>
            <label className="flex items-center gap-2 font-medium">
              <input type="checkbox" name="enabled" defaultChecked={config?.enabled} className="size-4 accent-primary" />
              {ta("activateAddOn")}
            </label>
            {isMail ? <>
              <label>SMTP-host<Input name="host" required defaultValue={smtp?.host} placeholder="smtp.example.com" /></label>
              <div className="grid grid-cols-2 gap-3">
                <label>{t("port")}<Input type="number" min={1} max={65535} name="port" required defaultValue={smtp?.port ?? 587} /></label>
                <label>{t("security")}<select className={select} name="security" defaultValue={smtp?.secure ? "tls" : "starttls"}>
                  <option value="starttls">STARTTLS (587)</option><option value="tls">SSL/TLS (465)</option>
                </select></label>
              </div>
              <label>{t("user")}<Input name="user" required defaultValue={smtp?.user} autoComplete="off" /></label>
              <label>{t("pass")}<Input name="pass" type="password" autoComplete="new-password" required={!smtp} placeholder={smtp ? "••••••••" : ""} /></label>
              <label>{t("sender")}<Input name="fromName" required defaultValue={smtp?.fromName} /></label>
              <label>{t("address")}<Input type="email" name="fromAddress" required defaultValue={smtp?.fromAddress} /></label>
            </> : <>
              <label>{t("mode")}<select name="mode" className={select} defaultValue={mollie?.mode ?? "test"}>
                <option value="test">{t("sandbox")}</option><option value="live">Live</option>
              </select></label>
              <label>Test API-key<Input name="testKey" type="password" autoComplete="new-password" placeholder={mollie?.hasTest ? "••••••••" : "test_…"} /></label>
              <label>Live API-key<Input name="liveKey" type="password" autoComplete="new-password" placeholder={mollie?.hasLive ? "••••••••" : "live_…"} /></label>
              <label>Webhook URL<Input readOnly value={webhook || t("urlMissing")} /></label>
            </>}
            {config?.fromEnv && <p className="text-xs text-muted-foreground">{t("envHelp")}</p>}
            {feedback}
            <DialogFooter>
              {config && !config.fromEnv && <Button type="button" className="mr-auto text-destructive" variant="ghost" disabled={busy} onClick={() => void submit("delete")}><Trash2 />{ta("delete")}</Button>}
              <Button type="button" variant="outline" disabled={busy} onClick={() => onOpenChange(false)}>{ta("cancel")}</Button>
              <Button type="submit" disabled={busy}>{busy ? ta("saving") : ta("saveChanges")}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </article>
  )
}
