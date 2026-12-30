import "server-only"

import { query } from "@/lib/db"
import type { ProductReview, ProductReviewSummary, ReviewStatus } from "@/lib/types"

interface ReviewRow {
  id: string; product_id: string; product_name?: string; user_name: string; rating: number
  title: string; content: string; status: ReviewStatus; created_at: string; updated_at: string
}

function mapReview(row: ReviewRow): ProductReview {
  return {
    id: row.id, productId: row.product_id, productName: row.product_name,
    userName: row.user_name, rating: row.rating, title: row.title, content: row.content,
    status: row.status, verifiedPurchase: true,
    createdAt: new Date(row.created_at).toISOString(), updatedAt: new Date(row.updated_at).toISOString(),
  }
}

const reviewSelect = `SELECT r.id, r.product_id, p.name AS product_name, u.name AS user_name,
  r.rating, r.title, r.content, r.status, r.created_at, r.updated_at
  FROM product_reviews r JOIN users u ON u.id=r.user_id JOIN products p ON p.id=r.product_id`

export async function getProductReviews(productId: string) {
  const result = await query<ReviewRow>(`${reviewSelect} WHERE r.product_id=$1 AND r.status='approved' ORDER BY r.created_at DESC`, [productId])
  const reviews = result.rows.map(mapReview)
  const distribution: ProductReviewSummary["distribution"] = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }
  for (const review of reviews) distribution[review.rating as 1 | 2 | 3 | 4 | 5]++
  const average = reviews.length ? reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length : 0
  return { reviews, summary: { average: Math.round(average * 10) / 10, count: reviews.length, distribution } }
}

export async function getUserReviews(userId: string) {
  const result = await query<ReviewRow & { order_item_id: string }>(`${reviewSelect.replace("r.rating", "r.order_item_id, r.rating")} WHERE r.user_id=$1 ORDER BY r.updated_at DESC`, [userId])
  return result.rows.map((row) => ({ ...mapReview(row), orderItemId: row.order_item_id }))
}

export async function getReviewEligibility(userId: string, productId: string) {
  const result = await query<{ order_item_id: string; review_id: string | null; rating: number | null; title: string | null; content: string | null }>(
    `SELECT oi.id AS order_item_id, r.id AS review_id, r.rating, r.title, r.content
     FROM order_items oi
     JOIN orders o ON o.id=oi.order_id
     LEFT JOIN product_reviews r ON r.order_item_id=oi.id AND r.user_id=o.user_id
     WHERE o.user_id=$1 AND oi.product_id=$2 AND o.status='delivered'
       AND (o.payment_status='paid' OR o.payment_method='cod')
     ORDER BY o.created_at DESC`,
    [userId, productId]
  )
  const reviewed = result.rows.find((row) => row.review_id)
  const available = reviewed ? null : result.rows[0]
  if (!available && !reviewed) return { eligible: false as const }
  return {
    eligible: true as const,
    newReviewOrderItemId: available?.order_item_id ?? null,
    existing: reviewed ? { orderItemId: reviewed.order_item_id, review: { id: reviewed.review_id!, rating: reviewed.rating!, title: reviewed.title ?? "", content: reviewed.content ?? "" } } : null,
  }
}

export async function saveReview(userId: string, input: { orderItemId: string; rating: number; title: string; content: string }) {
  const eligible = await query<{ product_id: string }>(`SELECT oi.product_id FROM order_items oi JOIN orders o ON o.id=oi.order_id
    WHERE oi.id=$1 AND o.user_id=$2 AND o.status='delivered' AND (o.payment_status='paid' OR o.payment_method='cod') AND oi.product_id IS NOT NULL`, [input.orderItemId, userId])
  const productId = eligible.rows[0]?.product_id
  if (!productId) throw new Error("NOT_ELIGIBLE")
  await query(`INSERT INTO product_reviews(product_id,user_id,order_item_id,rating,title,content,status)
    VALUES($1,$2,$3,$4,$5,$6,'approved') ON CONFLICT(user_id,product_id) DO UPDATE SET order_item_id=$3,rating=$4,title=$5,content=$6,status='approved',updated_at=NOW()`,
  [productId, userId, input.orderItemId, input.rating, input.title, input.content])
}

export async function deleteUserReview(userId: string, reviewId: string) {
  await query(`DELETE FROM product_reviews WHERE id=$1 AND user_id=$2`, [reviewId, userId])
}

export async function getAdminReviews(status?: ReviewStatus) {
  const result = await query<ReviewRow>(`${reviewSelect}${status ? " WHERE r.status=$1" : ""} ORDER BY r.created_at DESC`, status ? [status] : [])
  return result.rows.map(mapReview)
}

export async function moderateReview(id: string, status: ReviewStatus) {
  await query(`UPDATE product_reviews SET status=$2,updated_at=NOW() WHERE id=$1`, [id, status])
}
