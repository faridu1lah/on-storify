"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { hasScope } from "@/lib/permissions"
import { useSession } from "@/lib/session-context"
import { useTranslations } from "next-intl"

type CodPaymentStatus = "pending" | "paid"

export function PaymentStatusControl({ orderId, initialStatus }: { orderId: string; initialStatus: CodPaymentStatus }) {
  const ta = useTranslations("admin")
  const router = useRouter()
  const { user } = useSession()
  const [status, setStatus] = useState(initialStatus)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState("")

  if (!user || !hasScope({ role: user.role, scopes: user.scopes }, "orders.write")) return null

  async function changeStatus(nextStatus: CodPaymentStatus) {
    const previousStatus = status
    setStatus(nextStatus)
    setSaving(true)
    setMessage("")

    const response = await fetch("/api/admin/orders", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderId, paymentStatus: nextStatus }),
    })

    setSaving(false)
    if (!response.ok) {
      setStatus(previousStatus)
      setMessage(ta("paymentStatusUpdateFailed"))
      return
    }

    setMessage(ta("paymentStatusUpdated"))
    router.refresh()
  }

  return (
    <div className="space-y-1">
      <p className="text-xs uppercase text-muted-foreground">{ta("payment")}</p>
      <div className="flex items-center gap-2">
        <span className="font-medium capitalize">COD /</span>
        <select
          className="h-9 rounded border border-border bg-background px-2 text-sm capitalize"
          value={status}
          onChange={(event) => void changeStatus(event.target.value as CodPaymentStatus)}
          disabled={saving}
        >
          <option value="pending">{ta("pending")}</option>
          <option value="paid">{ta("paid")}</option>
        </select>
      </div>
      <p className="text-xs text-muted-foreground">{saving ? ta("saving") : message}</p>
    </div>
  )
}
