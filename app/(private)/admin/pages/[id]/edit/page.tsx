import { AdminPageEditorScreen } from "@/components/admin/page-editor-screen"

type Props = {
  params: Promise<{ id: string }>
}

export default async function AdminEditPagePage({ params }: Props) {
  const { id } = await params
  return <AdminPageEditorScreen pageId={id} />
}
