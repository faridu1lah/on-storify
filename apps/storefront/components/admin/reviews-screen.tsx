"use client"

import { useState } from "react"
import { Check, Star, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Stars } from "@/components/review-stars"
import type { ProductReview, ReviewStatus } from "@/lib/types"
import { useFormatter, useTranslations } from "next-intl"
import { toast } from "sonner"

export function AdminReviewsScreen({ initialReviews }: { initialReviews: ProductReview[] }) {
  const ta = useTranslations("admin"); const format = useFormatter(); const [reviews, setReviews] = useState(initialReviews); const [filter, setFilter] = useState<"all" | ReviewStatus>("all")
  const shown = filter === "all" ? reviews : reviews.filter((review) => review.status === filter)
  async function moderate(id: string, status: ReviewStatus) {
    const response = await fetch("/api/admin/reviews", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, status }) })
    if (!response.ok) return toast.error(ta("unableToUpdateReview"))
    setReviews((current) => current.map((review) => review.id === id ? { ...review, status } : review)); toast.success(ta("reviewUpdated"))
  }
  return <div className="space-y-6"><div><h1 className="text-2xl font-bold">{ta("reviews")}</h1><p className="text-sm text-muted-foreground">{ta("moderateVerifiedCustomerReviews")}</p></div>
    <div className="flex gap-2">{(["all","pending","approved","rejected"] as const).map((value) => <Button key={value} size="sm" variant={filter === value ? "default" : "outline"} onClick={() => setFilter(value)} className="capitalize">{ta(value)}</Button>)}</div>
    <div className="space-y-4">{shown.length === 0 ? <div className="rounded-xl border bg-card p-10 text-center text-muted-foreground">{ta("noReviewsFound")}</div> : shown.map((review) => <article key={review.id} className="rounded-xl border bg-card p-5 shadow-sm"><div className="flex flex-col justify-between gap-4 sm:flex-row"><div className="space-y-2"><div className="flex items-center gap-3"><Stars value={review.rating}/><span className="rounded-full bg-muted px-2 py-0.5 text-xs capitalize">{ta(review.status)}</span></div><h2 className="font-semibold">{review.title || ta("review")}</h2><p className="text-sm text-muted-foreground whitespace-pre-line">{review.content}</p><p className="text-xs text-muted-foreground"><strong className="text-foreground">{review.userName}</strong> · {review.productName} · {format.dateTime(new Date(review.createdAt), { year: "numeric", month: "numeric", day: "numeric" })}</p></div><div className="flex shrink-0 gap-2"><Button size="sm" onClick={() => void moderate(review.id,"approved")} disabled={review.status === "approved"}><Check className="mr-1 h-4 w-4"/>{ta("approve")}</Button><Button size="sm" variant="outline" onClick={() => void moderate(review.id,"rejected")} disabled={review.status === "rejected"}><X className="mr-1 h-4 w-4"/>{ta("reject")}</Button></div></div></article>)}</div>
  </div>
}
