import { AdminCollectionsScreen } from "@/components/admin/collections-screen"
import { getAdminCollections } from "@/lib/services/collections.service"
import { getUploadedImageList } from "@/lib/services/uploads.service"

export const dynamic = "force-dynamic"

export default async function AdminCollectionsPage() {
  const [collections, images] = await Promise.all([getAdminCollections(), getUploadedImageList()])
  return <AdminCollectionsScreen initialCollections={collections} initialImages={images} />
}
