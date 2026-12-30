"use client"

import { useEffect, useState } from "react"
import { CheckCircle2 } from "lucide-react"
import type { ProductReview, ProductReviewSummary } from "@/lib/types"
import { useFormatter, useTranslations } from "next-intl"
import { ReviewDialog } from "@/components/review-dialog"
import { Stars } from "@/components/review-stars"
import { cn } from "@/lib/utils"

const emptySummary: ProductReviewSummary = { average: 0, count: 0, distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } }

type Eligibility = { eligible: true; newReviewOrderItemId: string | null; existing: { orderItemId: string; review: { rating: number; title: string; content: string } } | null } | { eligible: false }

export function ProductReviews({ productId, productName }: { productId: string; productName: string }) {
  const t = useTranslations(); const format = useFormatter()
  const [reviews, setReviews] = useState<ProductReview[]>([])
  const [summary, setSummary] = useState(emptySummary)
  const [visibleCount, setVisibleCount] = useState(3)
  const [ratingFilter, setRatingFilter] = useState<number | null>(null)
  const [eligibility, setEligibility] = useState<Eligibility | null>(null)
  const shouldAutoOpen = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("review") === "1"
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    fetch(`/api/products/${productId}/reviews`, { signal })
      .then(response => response.json())
      .then(data => {
        if (signal.aborted) return
        setReviews(data.reviews ?? [])
        setSummary(data.summary ?? emptySummary)
      })
      .catch(() => {
        if (!signal.aborted) {
          setReviews([])
          setSummary(emptySummary)
        }
      })
    fetch(`/api/account/reviews?productId=${productId}`, { cache: "no-store", signal })
      .then(response => response.ok ? response.json() : { eligible: false })
      .then(data => { if (!signal.aborted) setEligibility(data) })
      .catch(() => { if (!signal.aborted) setEligibility({ eligible: false }) })
    return () => controller.abort()
  }, [productId, revision])
  const filteredReviews = ratingFilter ? reviews.filter((review) => review.rating === ratingFilter) : reviews

  return <section id="reviews" className="scroll-mt-24 border-t border-border py-16">
    <div className="mx-auto max-w-7xl px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4"><h2 className="font-serif text-3xl font-bold">{t("reviews.title")}</h2>{eligibility?.eligible ? <div className="flex flex-wrap gap-2">{eligibility.newReviewOrderItemId ? <ReviewDialog orderItemId={eligibility.newReviewOrderItemId} productName={productName} autoOpen={shouldAutoOpen} onSaved={() => setRevision(value => value + 1)} /> : null}{eligibility.existing ? <ReviewDialog orderItemId={eligibility.existing.orderItemId} productName={productName} existingReview={eligibility.existing.review} autoOpen={shouldAutoOpen && !eligibility.newReviewOrderItemId} onSaved={() => setRevision(value => value + 1)} /> : null}</div> : null}</div>
      <div className="mt-8 grid gap-10 md:grid-cols-[240px_1fr]">
        <div>
          <div className="flex items-end gap-2"><span className="text-4xl font-bold">{summary.average.toFixed(1)}</span><span className="pb-1 text-muted-foreground">/ 5</span></div>
          <Stars value={Math.round(summary.average)} />
          <p className="mt-2 text-sm text-muted-foreground">{summary.count} {t("reviews.reviewCount")}</p>
          <div className="mt-5 space-y-2"><button type="button" onClick={() => { setRatingFilter(null); setVisibleCount(3) }} className={cn("mb-1 text-xs font-semibold underline-offset-4 hover:underline", ratingFilter === null ? "text-primary" : "text-muted-foreground")}>{t("reviews.allRatings")}</button>{[5,4,3,2,1].map((rating) => <button type="button" key={rating} onClick={() => { setRatingFilter(rating); setVisibleCount(3) }} className={cn("flex w-full items-center gap-2 rounded px-1 py-0.5 text-xs transition hover:bg-secondary", ratingFilter === rating && "bg-secondary font-semibold text-primary")}><span className="w-3">{rating}</span><div className="h-2 flex-1 overflow-hidden rounded bg-secondary"><div className="h-full bg-primary" style={{width: `${summary.count ? (summary.distribution[rating as 1|2|3|4|5] / summary.count) * 100 : 0}%`}} /></div><span className="w-5 text-right text-muted-foreground">{summary.distribution[rating as 1|2|3|4|5]}</span></button>)}</div>
        </div>
        <div className="space-y-6">{filteredReviews.length === 0 ? <p className="text-muted-foreground">{ratingFilter ? t("reviews.noneForRating") : t("reviews.none")}</p> : filteredReviews.slice(0, visibleCount).map((review) => <article key={review.id} className="border-b border-border pb-6">
          <div className="flex flex-wrap items-center justify-between gap-2"><div><Stars value={review.rating}/><h3 className="mt-2 font-semibold">{review.title || t("reviews.review")}</h3></div><time className="text-xs text-muted-foreground">{format.dateTime(new Date(review.createdAt), { year: "numeric", month: "numeric", day: "numeric" })}</time></div>
          <p className="mt-3 text-sm leading-6 text-muted-foreground whitespace-pre-line">{review.content}</p>
          <div className="mt-3 flex items-center gap-3 text-xs"><span className="font-medium">{review.userName}</span><span className="flex items-center gap-1 text-emerald-700"><CheckCircle2 className="h-3.5 w-3.5"/>{t("reviews.verified")}</span></div>
        </article>)}{filteredReviews.length > 3 ? <div className="flex gap-3">{visibleCount < filteredReviews.length ? <button type="button" onClick={() => setVisibleCount((count) => count + 3)} className="text-sm font-semibold text-primary underline-offset-4 hover:underline">{t("reviews.loadMore")}</button> : <button type="button" onClick={() => setVisibleCount(3)} className="text-sm font-semibold text-primary underline-offset-4 hover:underline">{t("reviews.showLess")}</button>}</div> : null}</div>
      </div>
    </div>
  </section>
}

export function ProductReviewSummaryLink({ productId }: { productId: string }) {
  const t = useTranslations(); const [summary, setSummary] = useState(emptySummary)
  useEffect(() => { void fetch(`/api/products/${productId}/reviews`).then((response) => response.json()).then((data) => setSummary(data.summary ?? emptySummary)) }, [productId])
  return <a href="#reviews" className="mt-3 inline-flex items-center gap-2 rounded-sm text-sm text-muted-foreground underline-offset-4 hover:text-primary hover:underline" aria-label={`${summary.average.toFixed(1)} ${t("reviews.outOfFive")}, ${summary.count} ${t("reviews.reviewCount")}`}>
    <Stars value={Math.round(summary.average)} />
    <span className="font-medium text-foreground">{summary.average.toFixed(1)}</span>
    <span>({summary.count})</span>
  </a>
}
