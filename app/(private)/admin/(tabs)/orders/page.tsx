import { AdminOrdersScreen } from "@/components/admin/orders-screen"
import { getAdminOrders } from "@/lib/services/orders.service"

export const dynamic = "force-dynamic"

export default async function AdminOrdersPage() {
  const orders = await getAdminOrders()
  return <AdminOrdersScreen initialOrders={orders} />
}
