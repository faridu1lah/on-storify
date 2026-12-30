import "server-only"

import { query } from "@/lib/db"
import type { Product } from "@/lib/types"
import { rowsToProducts, type ProductRow } from "@/lib/services/products.service"

export async function getUserWishlistProductIds(userId: string): Promise<string[]> {
  const result = await query<{ product_id: string }>(`SELECT product_id FROM wishlists WHERE user_id = $1`, [userId])
  return result.rows.map((row) => row.product_id)
}

export async function getUserWishlistProducts(userId: string): Promise<Product[]> {
  const result = await query<ProductRow>(
    `SELECT p.*
     FROM wishlists w
     JOIN products p ON p.id = w.product_id
     WHERE w.user_id = $1
     ORDER BY w.created_at DESC`,
    [userId]
  )

  return rowsToProducts(result.rows)
}

export async function addWishlistItem(userId: string, productId: string): Promise<void> {
  await query(
    `INSERT INTO wishlists (user_id, product_id)
     VALUES ($1, $2)
     ON CONFLICT (user_id, product_id) DO NOTHING`,
    [userId, productId]
  )
}

export async function removeWishlistItem(userId: string, productId: string): Promise<void> {
  await query(`DELETE FROM wishlists WHERE user_id = $1 AND product_id = $2`, [userId, productId])
}
