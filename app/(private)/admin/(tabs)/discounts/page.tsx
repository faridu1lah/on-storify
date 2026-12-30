import { AdminDiscountsScreen } from "@/components/admin/discounts-screen"
import { getAdminDiscounts } from "@/lib/services/discounts.service"
import { getAdminCollections } from "@/lib/services/collections.service"
import { getCompanySettings } from "@/lib/services/company.service"

export default async function AdminDiscountsPage() {
  const [discounts, collections, company] = await Promise.all([getAdminDiscounts(), getAdminCollections(), getCompanySettings()])
  return <AdminDiscountsScreen initialDiscounts={discounts} collections={collections} brand={{ name: company.name, logoUrl: company.logoUrl, primaryColor: company.primaryColor, accentColor: company.accentColor, backgroundColor: company.backgroundColor, currency: company.currency, language: company.defaultLanguage }} />
}
