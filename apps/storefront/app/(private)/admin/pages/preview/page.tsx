import type { Metadata } from "next"
import { AdminPagePreviewClient } from "@/components/admin/page-preview-client"
import { getSiteUrl } from "@/lib/public-url"
import { createSeo } from "@/lib/seo"
import { getTranslations } from "next-intl/server"

export async function generateMetadata(): Promise<Metadata> {
  const { buildMetadata } = createSeo(await getSiteUrl())
  const t = await getTranslations("metadata")
  return buildMetadata({ title: t("previewTitle"), description: t("previewDescription"), path: "/admin/pages/preview", noIndex: true })
}

export default function AdminPagePreviewPage() {
  return <AdminPagePreviewClient />
}
