import { requireRole } from "@/lib/auth-guard"
import { query } from "@/lib/db"

export async function GET() {
  const { error } = await requireRole("admin")
  if (error) return error
  const { rows } = await query(
    `SELECT order_number,created_at,status,payment_status,total,payment_currency
     FROM orders ORDER BY created_at DESC, id`,
  )
  return Response.json(rows, {
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Disposition": 'attachment; filename="orders.json"',
    },
  })
}
