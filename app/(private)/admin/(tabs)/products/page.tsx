import { getCollectionOptions } from "@/lib/services/collections.service"
import { AdminProductsScreen } from "@/components/admin/products-screen"
import { getAllProducts } from "@/lib/services/products.service"

export const dynamic = "force-dynamic"

export default async function AdminProductsPage() {
  const [products, collections] = await Promise.all([getAllProducts(), getCollectionOptions()])
  return <AdminProductsScreen initialProducts={products} collections={collections} />
}
