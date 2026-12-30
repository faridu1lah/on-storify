import { AdminMenusScreen } from "@/components/admin/menus-screen"
import { getAdminCollections } from "@/lib/services/collections.service"
import { getAdminMenus } from "@/lib/services/menus.service"
import { getAdminPages } from "@/lib/services/pages.service"

export const dynamic = "force-dynamic"

export default async function AdminMenusPage() {
  const [initialMenus, pages, collections] = await Promise.all([
    getAdminMenus(),
    getAdminPages(),
    getAdminCollections(),
  ])

  return <AdminMenusScreen initialMenus={initialMenus} pages={pages} collections={collections} />
}
