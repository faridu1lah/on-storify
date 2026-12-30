"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"

type Props = {
  orderId: string
  item: { id: string; name: string; variantLabel: string; quantity: number; returnedQuantity: number; restockedQuantity: number }
  canWrite: boolean
}

export function OrderReturnControl({ orderId, item, canWrite }: Props) {
  const t = useTranslations("admin")
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const remaining = item.quantity - item.returnedQuantity

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    const form = new FormData(event.currentTarget)
    setSaving(true)
    setFailed(false)
    const response = await fetch("/api/admin/orders", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        orderId, itemId: item.id, expectedReturned: item.returnedQuantity,
        quantity: Number(form.get("quantity")), restock: form.has("restock"),
      }),
    }).catch(() => null)
    setSaving(false)
    setFailed(!response?.ok)
    if (response?.ok) setOpen(false)
    router.refresh()
  }

  return (
    <div className="flex items-center gap-2 text-xs">
      <span>{t("returnSummary", { count: item.returnedQuantity, stock: item.restockedQuantity })}</span>
      {canWrite && remaining > 0 && (
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild><Button size="sm" variant="outline">{t("recordReturn")}</Button></DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{item.name} {item.variantLabel}</DialogTitle>
              <DialogDescription>{t("returnHelp")}</DialogDescription>
            </DialogHeader>
            <form onSubmit={submit} className="grid gap-4">
              <label>{t("qty")} <input className="w-20 rounded border p-2" name="quantity" type="number" min={1} max={remaining} defaultValue={1} required /></label>
              <label><input type="checkbox" name="restock" /> {t("restockReturn")}</label>
              {failed && <p role="alert" className="text-sm text-destructive">{t("returnFailed")}</p>}
              <Button disabled={saving}>{t("recordReturn")}</Button>
            </form>
          </DialogContent>
        </Dialog>
      )}
    </div>
  )
}
