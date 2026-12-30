import { notFound } from "next/navigation"
import { CollectionFormPage } from "@/components/admin/collection-form-page"
import { getAdminCollectionById } from "@/lib/services/collections.service"

interface PageProps {
  params: Promise<{ id: string }>
}

export default async function AdminEditCollectionPage({ params }: PageProps) {
  const { id } = await params
  const collection = await getAdminCollectionById(id)

  if (!collection) notFound()

  return <CollectionFormPage initialCollection={collection} />
}
