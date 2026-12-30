import "server-only"

import { query } from "@/lib/db"

export async function getAdminStats() {
  const [users, products, orders, collections] = await Promise.all([
    query<{ count: string }>(`SELECT COUNT(*)::text AS count FROM users`),
    query<{ count: string }>(`SELECT COUNT(*)::text AS count FROM products`),
    query<{ count: string }>(`SELECT COUNT(*)::text AS count FROM orders`),
    query<{ count: string }>(`SELECT COUNT(*)::text AS count FROM collections`),
  ])

  return {
    users: Number(users.rows[0]?.count ?? 0),
    products: Number(products.rows[0]?.count ?? 0),
    orders: Number(orders.rows[0]?.count ?? 0),
    collections: Number(collections.rows[0]?.count ?? 0),
  }
}
