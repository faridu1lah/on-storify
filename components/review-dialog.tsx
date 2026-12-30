"use client"

import { useState } from "react"
import { Star } from "lucide-react"
import { toast } from "sonner"
import { Stars } from "@/components/review-stars"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { useTranslations } from "next-intl"

export function ReviewDialog({ orderItemId, productName, existingReview, onSaved, autoOpen = false }: { orderItemId: string; productName: string; existingReview?: { rating: number; title: string; content: string } | null; onSaved?: () => void; autoOpen?: boolean }) {
  const t = useTranslations(); const [open, setOpen] = useState(autoOpen); const [rating, setRating] = useState(existingReview?.rating ?? 5); const [title, setTitle] = useState(existingReview?.title ?? ""); const [content, setContent] = useState(existingReview?.content ?? ""); const [saving, setSaving] = useState(false)
  const reviewKey = JSON.stringify([orderItemId, existingReview?.rating, existingReview?.title, existingReview?.content])
  const [previousKey, setPreviousKey] = useState(reviewKey)
  const [previousAutoOpen, setPreviousAutoOpen] = useState(autoOpen)
  if (previousKey !== reviewKey) {
    setPreviousKey(reviewKey)
    setRating(existingReview?.rating ?? 5)
    setTitle(existingReview?.title ?? "")
    setContent(existingReview?.content ?? "")
  }
  if (previousAutoOpen !== autoOpen) {
    setPreviousAutoOpen(autoOpen)
    if (autoOpen) setOpen(true)
  }
  async function submit(event: React.FormEvent) {
    event.preventDefault(); setSaving(true)
    const response = await fetch("/api/account/reviews", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ orderItemId, rating, title, content }) }).catch(() => null)
    setSaving(false)
    if (!response?.ok) return toast.error(t("reviews.saveFailed"))
    if (autoOpen && typeof window !== "undefined") {
      const url = new URL(window.location.href)
      url.searchParams.delete("review")
      window.history.replaceState({}, "", `${url.pathname}${url.search}${url.hash}`)
    }
    toast.success(t("reviews.submitted")); setOpen(false); onSaved?.()
  }
  return <Dialog open={open} onOpenChange={setOpen}><DialogTrigger asChild><Button size="sm" variant="outline" className="shrink-0"><Star className="mr-1 h-3.5 w-3.5"/>{existingReview ? t("reviews.edit") : t("reviews.write")}</Button></DialogTrigger><DialogContent>
    <DialogHeader><DialogTitle>{existingReview ? t("reviews.edit") : t("reviews.write")}</DialogTitle><DialogDescription>{productName} · {t("reviews.moderationNotice")}</DialogDescription></DialogHeader>
    <form onSubmit={submit} className="space-y-4"><div><label className="mb-2 block text-sm font-medium">{t("reviews.rating")}</label><Stars value={rating} interactive onChange={setRating}/></div><Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} placeholder={t("reviews.titleOptional")} /><Textarea value={content} onChange={(e) => setContent(e.target.value)} minLength={10} maxLength={2000} required className="min-h-32" placeholder={t("reviews.contentPlaceholder")} /><Button type="submit" disabled={saving}>{saving ? t("reviews.saving") : t("reviews.submit")}</Button></form>
  </DialogContent></Dialog>
}
