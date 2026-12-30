import { AdminCustomersTab } from "@/components/admin/tabs/customers-tab"
import { getCompanySettings } from "@/lib/services/company.service"
import { getAdminCustomers } from "@/lib/services/users.service"

export const dynamic = "force-dynamic"

export default async function AdminCustomersPage() {
  const [customers, settings] = await Promise.all([getAdminCustomers(), getCompanySettings({ fresh: true })])
  return <AdminCustomersTab customers={customers} currency={settings.currency} />
}
