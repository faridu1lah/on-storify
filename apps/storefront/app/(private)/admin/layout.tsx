import Link from "next/link"
import {inSetup} from "@/lib/onboarding"
import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { getSessionUser } from "@/lib/auth"
import { getSiteUrl } from "@/lib/public-url"
import { createSeo } from "@/lib/seo"
import { AdminShell } from "@/components/admin/admin-shell"
import { getCompanySettings } from "@/lib/services/company.service"
import { getTranslations } from "next-intl/server"

export async function generateMetadata(): Promise<Metadata> {
  const { buildMetadata } = createSeo(await getSiteUrl())
  const t = await getTranslations("metadata")
  return buildMetadata({ title: t("adminTitle"), description: t("adminDescription"), path: "/admin", noIndex: true })
}

export const dynamic = "force-dynamic"

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const [user, settings] = await Promise.all([getSessionUser(), getCompanySettings()])

  if (!user) {
    redirect("/login?next=/admin")
  }

  if (user.role !== "admin" && user.role !== "employee") {
    redirect("/account")
  }

  return <AdminShell shopName={settings.name} logoUrl={settings.logoUrl}>{await inSetup()&&user.role==="admin"&&<nav className="flex gap-5 p-4 bg-amber-50 text-stone-900"><strong>Winkel nog niet gepubliceerd</strong><Link href="/admin/setup">Inrichting</Link><Link href="/admin/publish">Publicatiecontrole</Link></nav>}{children}</AdminShell>
}
