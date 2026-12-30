import { AdminOverviewTab } from "@/components/admin/tabs/overview-tab"
import { getAdminStats } from "@/lib/services/admin-stats.service"
import { getAdminOrders } from "@/lib/services/orders.service"

export const dynamic = "force-dynamic"

export default async function AdminOverviewPage() {
  const [stats, orders] = await Promise.all([
    getAdminStats(),
    getAdminOrders({ limit: 5 }),
  ])
  const revenue = orders.reduce((sum, order) => sum + order.total, 0)

  return <AdminOverviewTab revenue={revenue} stats={stats} orders={orders} />
}
