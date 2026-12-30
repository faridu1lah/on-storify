import "server-only"

import { query } from "@/lib/db"
import type { CartItem } from "@/lib/types"
import { rowsToProducts, type ProductRow } from "@/lib/services/products.service"
import { getProductStock } from "@/lib/product-price"

interface CartItemRow {
  product_id: string
  variant_id: string | null
  quantity: number
}

async function getCartId(userId: string): Promise<string | null> {
  const existing = await query<{ id: string }>(`SELECT id FROM carts WHERE user_id = $1 LIMIT 1`, [userId])
  return existing.rows[0]?.id ?? null
}

async function getOrCreateCartId(userId: string): Promise<string> {
  const existingId = await getCartId(userId)
  if (existingId) return existingId

  const inserted = await query<{ id: string }>(`INSERT INTO carts (user_id) VALUES ($1) RETURNING id`, [userId])
  return inserted.rows[0].id
}

export async function getUserCart(userId: string): Promise<CartItem[]> {
  const cartId = await getCartId(userId)
  if (!cartId) return []

  const itemResult = await query<CartItemRow>(
    `SELECT product_id, variant_id, quantity FROM cart_items WHERE cart_id = $1 ORDER BY created_at DESC`,
    [cartId]
  )

  if (itemResult.rows.length === 0) return []

  const productIds = itemResult.rows.map((i) => i.product_id)
  const productResult = await query<ProductRow>(`SELECT * FROM products WHERE id = ANY($1::uuid[])`, [productIds])

  const products = await rowsToProducts(productResult.rows)
  const productMap = new Map(products.map((product) => [product.id, product]))

  return itemResult.rows
    .map((item) => {
      const product = productMap.get(item.product_id)
      if (!product) return null
      return {
        product,
        quantity: item.quantity,
        variantId: item.variant_id ?? undefined,
        variantLabel: item.variant_id ? Object.entries(product.variants.find(v => v.id === item.variant_id)?.optionValues ?? {}).map(([k,v]) => `${k}: ${v}`).join(", ") : "",
      }
    })
    .filter(Boolean) as CartItem[]
}

export async function upsertCartItem(
  userId: string,
  payload: { productId: string; variantId?: string; quantity: number }
): Promise<void> {
  const productResult = await query<ProductRow>(`SELECT * FROM products WHERE id = $1 LIMIT 1`, [payload.productId])
  const product = productResult.rows[0] ? (await rowsToProducts(productResult.rows))[0] : null

  if (!product) {
    throw new Error("Product not found")
  }

  const availableStock = getProductStock(product, payload.variantId)
  if (availableStock <= 0) {
    throw new Error("This product is sold out")
  }

  const cartId = await getOrCreateCartId(userId)
  const safeQuantity = Math.min(payload.quantity, availableStock)

  await query(
    `INSERT INTO cart_items (cart_id, product_id, variant_id, quantity)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (cart_id, product_id, variant_id)
     DO UPDATE SET quantity = EXCLUDED.quantity`,
    [cartId, payload.productId, payload.variantId ?? null, safeQuantity]
  )
}

export async function removeCartItem(
  userId: string,
  payload: { productId: string; variantId?: string }
): Promise<void> {
  const cartId = await getOrCreateCartId(userId)

  await query(
    `DELETE FROM cart_items
     WHERE cart_id = $1 AND product_id = $2 AND variant_id IS NOT DISTINCT FROM $3`,
    [cartId, payload.productId, payload.variantId ?? null]
  )
}

export async function clearUserCart(userId: string): Promise<void> {
  const cartId = await getOrCreateCartId(userId)
  await query(`DELETE FROM cart_items WHERE cart_id = $1`, [cartId])
}
