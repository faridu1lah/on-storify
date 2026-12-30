import { AdminShippingScreen } from "@/components/admin/shipping-screen"
import { getCompanySettings } from "@/lib/services/company.service"
import { getAdminShippingRules } from "@/lib/services/shipping-rules.service"

export const dynamic = "force-dynamic"

export default async function AdminShippingPage() {
  const [rules, settings] = await Promise.all([getAdminShippingRules({ fresh: true }), getCompanySettings({ fresh: true })])

  return (
    <AdminShippingScreen
      initialRules={rules}
      currency={settings.currency}
      deliveryCountries={settings.deliveryCountries}
    />
  )
}
