import Link from "next/link"
import { AdminSettingsScreen } from "@/components/admin/settings-screen"
import { getCompanySettings } from "@/lib/services/company.service"
import { getShopSetupStatus } from "@/lib/services/shop-setup.service"

export const dynamic = "force-dynamic"

export default async function AdminSettingsPage() {
  const [settings, status] = await Promise.all([getCompanySettings({ fresh: true }), getShopSetupStatus()])
  const taskIds = new Set(["shop-details", "shop-settings", "active-homepage", "store-menus"])
  const tasks = status.tasks.filter((task) => taskIds.has(task.id))
  const setupProgress = tasks.length
    ? Math.round((tasks.filter((task) => task.completed).length / tasks.length) * 100)
    : 0
  const managedDomains = Boolean(process.env.PLATFORM_DATABASE_READ_URL)
  return (
    <>
      {managedDomains && (
        <Link className="inline-block mb-4 font-medium underline" href="/admin/settings/domains">
          Domeinen beheren →
        </Link>
      )}
      <AdminSettingsScreen
        managedDomains={managedDomains}
        initialSettings={settings}
        setupProgress={setupProgress}
      />
    </>
  )
}
