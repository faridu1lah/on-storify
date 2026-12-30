import { notFound } from "next/navigation"
import { AdminMediaEditorScreen } from "@/components/admin/media-editor-screen"
import { getUploadedImageListItem } from "@/lib/services/uploads.service"

export default async function AdminMediaEditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const image = await getUploadedImageListItem(id)

  if (!image) notFound()

  return <AdminMediaEditorScreen image={image} />
}
