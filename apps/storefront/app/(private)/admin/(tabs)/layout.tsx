import { redirect } from "next/navigation"
import { getShopSetupStatus } from "@/lib/services/shop-setup.service"
import { getSessionUser } from "@/lib/auth"

export const dynamic = "force-dynamic"

export default async function AdminTabsLayout({ children }: { children: React.ReactNode }) {
  const [status, user] = await Promise.all([getShopSetupStatus(), getSessionUser()])

  if (user?.role === "admin" && !status.wizardCompleted) {
    redirect("/admin/setup")
  }

  return children
}
