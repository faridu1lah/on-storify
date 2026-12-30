import { ProductFormPage } from "@/components/admin/product-form-page"
import { getAdminCollections } from "@/lib/services/collections.service"
import { getProductOptions } from "@/lib/services/product-options.service"
import { getCompanySettings } from "@/lib/services/company.service"

export default async function AdminNewProductPage() {
  const [collections, options, company] = await Promise.all([getAdminCollections(), getProductOptions(), getCompanySettings()])

  return <ProductFormPage collections={collections} options={options} />
}
