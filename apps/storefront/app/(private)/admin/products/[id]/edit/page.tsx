import { notFound } from "next/navigation"
import { ProductFormPage } from "@/components/admin/product-form-page"
import { getAdminCollections } from "@/lib/services/collections.service"
import { getProductById } from "@/lib/services/products.service"
import { getProductOptions } from "@/lib/services/product-options.service"
import { getCompanySettings } from "@/lib/services/company.service"

interface PageProps {
  params: Promise<{ id: string }>
}

export default async function AdminEditProductPage({ params }: PageProps) {
  const { id } = await params
  const [collections, product, options, company] = await Promise.all([getAdminCollections(), getProductById(id), getProductOptions(), getCompanySettings()])

  if (!product) notFound()

  return <ProductFormPage collections={collections} initialProduct={product} options={options} />
}
