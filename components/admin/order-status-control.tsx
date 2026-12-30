"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { useTranslations } from "next-intl"
import { useSession } from "@/lib/session-context"
import { hasScope } from "@/lib/permissions"

type OrderStatus = "processing" | "shipped" | "delivered" | "cancelled"

type OrderStatusControlProps = {
  orderId: string
  initialStatus: OrderStatus
  initialTrackingLink: string
}

export function OrderStatusControl({ orderId, initialStatus, initialTrackingLink = "" }: OrderStatusControlProps) {
  const router = useRouter()
  const t = useTranslations()
  const { user } = useSession()
  const [status, setStatus] = useState<OrderStatus>(initialStatus)
  const [trackingLink, setTrackingLink] = useState(initialTrackingLink)
  const [trackingDialogOpen, setTrackingDialogOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState("")

  async function handleStatusChange(nextStatus: OrderStatus, nextTrackingLink?: string) {
    const previousStatus = status
    setStatus(nextStatus)
    setSaving(true)
    setMessage("")

    const response = await fetch("/api/admin/orders", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderId, status: nextStatus, trackingNumber: nextTrackingLink || undefined }),
    })

    setSaving(false)
    if (!response.ok) {
      setStatus(previousStatus)
      setMessage(t("order.statusFailed"))
      return
    }

    if (nextTrackingLink) setTrackingLink(nextTrackingLink)
    setMessage(t("order.statusUpdated"))
    setTrackingDialogOpen(false)
    router.refresh()
  }

  function selectStatus(nextStatus: OrderStatus) {
    if (nextStatus === "shipped") {
      setTrackingDialogOpen(true)
      return
    }
    void handleStatusChange(nextStatus)
  }

  const trackingLinkIsValid = !trackingLink.trim() || /^https?:\/\//i.test(trackingLink)

  if (!user || !hasScope({ role: user.role, scopes: user.scopes }, "orders.write")) return null

  return (
    <div className="space-y-1">
      <p className="text-xs uppercase text-muted-foreground">{t("order.status")}</p>
      <select
        className="h-9 rounded border border-border bg-background px-2 text-sm"
        value={status}
        onChange={(e) => selectStatus(e.target.value as OrderStatus)}
        disabled={saving || status === "cancelled" || status === "delivered"}
      >
        <option disabled={status !== "processing"} value="processing">{t("order.processing")}</option>
        <option value="shipped">{t("order.shipped")}</option>
        <option value="delivered">{t("order.delivered")}</option>
        <option disabled={status !== "processing"} value="cancelled">{t("order.cancelled")}</option>
      </select>
      <p className="text-xs text-muted-foreground">{saving ? t("order.saving") : message}</p>

      <Dialog open={trackingDialogOpen} onOpenChange={setTrackingDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("order.addTrackingLink")}</DialogTitle>
            <DialogDescription>{t("order.trackingLinkHelp")}</DialogDescription>
          </DialogHeader>
          <input
            type="url"
            className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
            placeholder="https://..."
            value={trackingLink}
            onChange={(event) => setTrackingLink(event.target.value)}
            autoFocus
          />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setTrackingDialogOpen(false)}>{t("order.cancel")}</Button>
            <Button type="button" disabled={!trackingLinkIsValid || saving} onClick={() => void handleStatusChange("shipped", trackingLink.trim() || undefined)}>
              {saving ? t("order.saving") : t("order.markShipped")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
