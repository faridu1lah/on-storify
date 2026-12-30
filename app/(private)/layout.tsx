import type { Metadata } from "next"
import { getSiteUrl } from "@/lib/public-url"
import { createSeo } from "@/lib/seo"
import { getTranslations } from "next-intl/server"

export async function generateMetadata(): Promise<Metadata> {
  const { buildMetadata } = createSeo(await getSiteUrl())
  const t = await getTranslations("metadata")
  return buildMetadata({ description: t("privateDescription"), noIndex: true })
}

export default function PrivateLayout({ children }: { children: React.ReactNode }) {
  return children
}
