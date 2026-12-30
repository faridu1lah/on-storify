import { AdminMediaScreen } from "@/components/admin/media-screen"
import { getUploadedImageList } from "@/lib/services/uploads.service"

export default async function AdminMediaPage() {
  const images = await getUploadedImageList()
  return <AdminMediaScreen initialImages={images} />
}
