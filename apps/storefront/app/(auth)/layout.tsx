import type { Metadata } from "next"
import { getSiteUrl } from "@/lib/public-url"
import { createSeo } from "@/lib/seo"
import { getTranslations } from "next-intl/server"

export async function generateMetadata(): Promise<Metadata> {
  const { buildMetadata } = createSeo(await getSiteUrl())
  const t = await getTranslations("metadata")
  return buildMetadata({ description: t("authDescription"), noIndex: true })
}

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return children
}
