import { redirect } from "next/navigation"
import { getShopSetupStatus } from "@/lib/services/shop-setup.service"
import { getSessionUser } from "@/lib/auth"
import { firstAllowedAdminPath } from "@/lib/permissions"

type PageProps = {
  searchParams?: Promise<{ tab?: string }>
}

const legacyTabRedirects: Record<string, string> = {
  overview: "/admin/overview",
  collections: "/admin/collections",
  products: "/admin/products",
  orders: "/admin/orders",
  customers: "/admin/customers",
  pages: "/admin/pages",
  discounts: "/admin/discounts",
  shipping: "/admin/shipping",
  menus: "/admin/menus",
  media: "/admin/media",
  settings: "/admin/settings",
}

export default async function AdminPage({ searchParams }: PageProps) {
  const params = await searchParams
  const destination = params?.tab ? legacyTabRedirects[params.tab] : null
  const [setupStatus, user] = await Promise.all([getShopSetupStatus(), getSessionUser()])
  if (user?.role === "employee") redirect(firstAllowedAdminPath(user) ?? "/account")
  redirect(destination ?? (setupStatus.wizardCompleted ? "/admin/overview" : "/admin/setup"))
}
