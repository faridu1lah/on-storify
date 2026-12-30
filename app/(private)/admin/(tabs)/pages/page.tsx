import { AdminPagesScreen } from "@/components/admin/pages-screen"
import { getAdminPages } from "@/lib/services/pages.service"

export const dynamic = "force-dynamic"

export default async function AdminPagesPage() {
  const pages = await getAdminPages()
  return <AdminPagesScreen initialPages={pages} />
}
