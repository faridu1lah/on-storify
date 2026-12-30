import "server-only"

import { query } from "@/lib/db"
import { formatPrice } from "@/lib/money"
import { getCompanySettings } from "@/lib/services/company.service"
import { roundCurrency } from "@/lib/services/shared/currency"

interface DiscountRow {
  id: string
  code: string
  type: "percent" | "fixed"
  value: number
  min_total: number | null
  starts_at: string | null
  ends_at: string | null
  is_active: boolean
  show_in_popup: boolean
  collection_id: string | null
  collection_slug?: string | null
  collection_title?: string | null
  promotional_text: string | null
  created_at?: string
  updated_at?: string
}

export type AdminDiscount = {
  id: string
  code: string
  type: "percent" | "fixed"
  value: number
  minTotal: number | null
  startsAt: string | null
  endsAt: string | null
  isActive: boolean
  showInPopup: boolean
  collectionId: string | null
  collectionSlug: string | null
  collectionTitle: string | null
  promotionalText: string | null
  createdAt: string | null
  updatedAt: string | null
}

export type DiscountInput = {
  id?: string
  code: string
  type: "percent" | "fixed"
  value: number
  minTotal?: number | null
  startsAt?: string | null
  endsAt?: string | null
  isActive: boolean
  showInPopup: boolean
  collectionId?: string | null
  promotionalText?: string | null
}

export async function getAdminDiscounts(): Promise<AdminDiscount[]> {
  const result = await query<DiscountRow>(
    `SELECT d.id, d.code, d.type, d.value, d.min_total, d.starts_at, d.ends_at, d.is_active, d.show_in_popup,
            d.collection_id, c.slug AS collection_slug, c.title AS collection_title, d.promotional_text, d.created_at, d.updated_at
     FROM discounts d
     LEFT JOIN collections c ON c.id = d.collection_id
     ORDER BY created_at DESC`
  )

  return result.rows.map((row) => ({
    id: row.id,
    code: row.code,
    type: row.type,
    value: Number(row.value),
    minTotal: row.min_total == null ? null : Number(row.min_total),
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    isActive: row.is_active,
    showInPopup: row.show_in_popup,
    collectionId: row.collection_id,
    collectionSlug: row.collection_slug ?? null,
    collectionTitle: row.collection_title ?? null,
    promotionalText: row.promotional_text ?? null,
    createdAt: row.created_at ?? null,
    updatedAt: row.updated_at ?? null,
  }))
}

export async function createDiscount(input: DiscountInput): Promise<string> {
  const code = input.code.trim().toUpperCase()
  const result = await query<{ id: string }>(
    `INSERT INTO discounts (code, type, value, min_total, starts_at, ends_at, is_active, show_in_popup, collection_id, promotional_text)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     RETURNING id`,
    [code, input.type, input.value, input.minTotal ?? null, input.startsAt ?? null, input.endsAt ?? null, input.isActive, input.showInPopup, input.collectionId ?? null, input.promotionalText?.trim() || null]
  )

  return result.rows[0].id
}

export async function updateDiscount(input: DiscountInput & { id: string }): Promise<void> {
  const code = input.code.trim().toUpperCase()
  await query(
    `UPDATE discounts
     SET code = $2,
         type = $3,
         value = $4,
         min_total = $5,
         starts_at = $6,
         ends_at = $7,
         is_active = $8,
         show_in_popup = $9,
         collection_id = $10,
         promotional_text = $11,
         updated_at = NOW()
     WHERE id = $1`,
    [input.id, code, input.type, input.value, input.minTotal ?? null, input.startsAt ?? null, input.endsAt ?? null, input.isActive, input.showInPopup, input.collectionId ?? null, input.promotionalText?.trim() || null]
  )
}

export async function getPopupDiscount(): Promise<Pick<AdminDiscount, "id" | "code" | "type" | "value" | "minTotal"> | null> {
  const result = await query<DiscountRow>(
    `SELECT id, code, type, value, min_total, starts_at, ends_at, is_active, show_in_popup
     FROM discounts
     WHERE is_active = TRUE
       AND show_in_popup = TRUE
       AND (starts_at IS NULL OR starts_at <= NOW())
       AND (ends_at IS NULL OR ends_at >= NOW())
     ORDER BY updated_at DESC
     LIMIT 1`
  )
  const row = result.rows[0]
  return row ? { id: row.id, code: row.code, type: row.type, value: Number(row.value), minTotal: row.min_total == null ? null : Number(row.min_total) } : null
}

export async function getActivePopupDiscountById(id: string): Promise<Pick<AdminDiscount, "id" | "code" | "type" | "value" | "minTotal" | "collectionTitle"> | null> {
  const result = await query<DiscountRow>(
    `SELECT d.id, d.code, d.type, d.value, d.min_total, d.starts_at, d.ends_at, d.is_active, d.show_in_popup,
            d.collection_id, c.title AS collection_title
     FROM discounts d
     LEFT JOIN collections c ON c.id = d.collection_id
     WHERE d.id = $1
       AND d.is_active = TRUE
       AND d.show_in_popup = TRUE
       AND (d.starts_at IS NULL OR d.starts_at <= NOW())
       AND (d.ends_at IS NULL OR d.ends_at >= NOW())
     LIMIT 1`,
    [id]
  )
  const row = result.rows[0]
  return row ? { id: row.id, code: row.code, type: row.type, value: Number(row.value), minTotal: row.min_total == null ? null : Number(row.min_total), collectionTitle: row.collection_title ?? null } : null
}

export async function deleteDiscount(id: string): Promise<void> {
  await query(`DELETE FROM discounts WHERE id = $1`, [id])
}

export type DiscountEvaluation =
  | {
      valid: true
      id: string
      code: string
      type: "percent" | "fixed"
      value: number
      minTotal: number | null
      discountAmount: number
      subtotal: number
      totalAfterDiscount: number
    }
  | {
      valid: false
      reason: string
    }

export async function evaluateDiscountCode(code: string, subtotal: number, collectionSubtotals: Record<string, number> = {}): Promise<DiscountEvaluation> {
  const trimmedCode = code.trim()
  if (!trimmedCode) return { valid: false, reason: "Discount code is required" }
  if (!Number.isFinite(subtotal) || subtotal <= 0) return { valid: false, reason: "Cart subtotal is invalid" }

  const result = await query<DiscountRow>(
    `SELECT d.id, d.code, d.type, d.value, d.min_total, d.starts_at, d.ends_at, d.is_active, d.show_in_popup,
            d.collection_id, c.slug AS collection_slug, c.title AS collection_title
     FROM discounts d
     LEFT JOIN collections c ON c.id = d.collection_id
     WHERE LOWER(d.code) = LOWER($1)
     LIMIT 1`,
    [trimmedCode]
  )
  const discount = result.rows[0]
  if (!discount) return { valid: false, reason: "Discount code not found" }
  if (!discount.is_active) return { valid: false, reason: "Discount code is inactive" }

  const now = Date.now()
  if (discount.starts_at && new Date(discount.starts_at).getTime() > now) {
    return { valid: false, reason: "Discount is not active yet" }
  }
  if (discount.ends_at && new Date(discount.ends_at).getTime() < now) {
    return { valid: false, reason: "Discount has expired" }
  }

  const baseSubtotal = roundCurrency(discount.collection_slug ? Number(collectionSubtotals[discount.collection_slug] ?? 0) : subtotal)
  if (baseSubtotal <= 0) return { valid: false, reason: `This discount only applies to ${discount.collection_title ?? "the selected collection"}` }
  const minTotal = discount.min_total != null ? Number(discount.min_total) : null
  if (minTotal != null && baseSubtotal < minTotal) {
    const company = await getCompanySettings()
    return { valid: false, reason: `Minimum eligible total is ${formatPrice(minTotal, company.currency, company.defaultLanguage)}` }
  }
  const rawAmount = discount.type === "percent" ? (baseSubtotal * Number(discount.value)) / 100 : Number(discount.value)
  const discountAmount = roundCurrency(Math.max(0, Math.min(baseSubtotal, rawAmount)))
  const totalAfterDiscount = roundCurrency(subtotal - discountAmount)

  return {
    valid: true,
    id: discount.id,
    code: discount.code,
    type: discount.type,
    value: Number(discount.value),
    minTotal,
    discountAmount,
    subtotal: baseSubtotal,
    totalAfterDiscount,
  }
}
