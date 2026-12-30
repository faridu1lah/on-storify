import type { Metadata } from "next"
import { AccountLayoutClient } from "@/components/account-layout-client"
import { getSiteUrl } from "@/lib/public-url"
import { createSeo } from "@/lib/seo"
import { getTranslations } from "next-intl/server"

export async function generateMetadata(): Promise<Metadata> {
  const { buildMetadata } = createSeo(await getSiteUrl())
  const t = await getTranslations("metadata")
  return buildMetadata({ title: t("accountTitle"), description: t("accountDescription"), path: "/account", noIndex: true })
}

export default function AccountLayout({ children }: { children: React.ReactNode }) {
  return <AccountLayoutClient>{children}</AccountLayoutClient>
}
