import { NextResponse } from "next/server"
import { z } from "zod"
import { requireUser } from "@/lib/auth-guard"
import { deleteUserReview, getReviewEligibility, getUserReviews, saveReview } from "@/lib/services/reviews.service"
import { checkRateLimit, rateLimitResponse } from "@/lib/rate-limit"

const reviewSchema = z.object({ orderItemId: z.string().uuid(), rating: z.number().int().min(1).max(5), title: z.string().trim().max(100).default(""), content: z.string().trim().min(10).max(2000) })

export async function GET(request: Request) {
  const { user, error } = await requireUser(); if (error || !user) return error
  const productId = new URL(request.url).searchParams.get("productId")
  if (productId) {
    const parsed = z.string().uuid().safeParse(productId)
    if (!parsed.success) return NextResponse.json({ error: "Invalid product" }, { status: 400 })
    return NextResponse.json(await getReviewEligibility(user.id, parsed.data))
  }
  return NextResponse.json({ reviews: await getUserReviews(user.id) })
}
export async function POST(request: Request) {
  const { user, error } = await requireUser(); if (error || !user) return error
  try {
    const rateLimit = await checkRateLimit({ namespace: "product-review", identifier: user.id, limit: 10, windowSeconds: 3600 })
    if (!rateLimit.allowed) return rateLimitResponse(rateLimit.retryAfter)
    await saveReview(user.id, reviewSchema.parse(await request.json())); return NextResponse.json({ ok: true })
  }
  catch (error) {
    if (error instanceof Error && error.message === "NOT_ELIGIBLE") return NextResponse.json({ error: "Only paid, delivered purchases can be reviewed." }, { status: 403 })
    return NextResponse.json({ error: "Invalid review" }, { status: 400 })
  }
}
export async function DELETE(request: Request) {
  const { user, error } = await requireUser(); if (error || !user) return error
  const parsed = z.object({ id: z.string().uuid() }).safeParse(await request.json())
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 })
  await deleteUserReview(user.id, parsed.data.id); return NextResponse.json({ ok: true })
}
