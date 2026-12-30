import { redirect } from "next/navigation"
import { getTranslations } from "next-intl/server"
import { LoginForm } from "@/components/auth/login-form"
import { getSessionUser } from "@/lib/auth"
import { getShopSetupStatus } from "@/lib/services/shop-setup.service"
import { firstAllowedAdminPath } from "@/lib/permissions"

interface LoginPageProps {
  searchParams: Promise<{ next?: string }>
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const t = await getTranslations("auth")
  const user = await getSessionUser()
  const params = await searchParams
  const next = params.next?.startsWith("/") && !params.next.startsWith("//") && !params.next.startsWith("/\\")
    ? params.next
    : "/account"

  if (user) {
    if (user.role === "admin") {
      const setupStatus = await getShopSetupStatus()
      redirect(setupStatus.wizardCompleted ? "/admin/overview" : "/admin/setup")
    }

    if (user.role === "employee") redirect(firstAllowedAdminPath(user) ?? "/account")

    redirect(next)
  }

  return (
    <>
      <main className="pt-24 min-h-[70vh]">
        <div className="mx-auto max-w-md px-6 py-16">
          <h1 className="font-serif text-3xl font-bold text-foreground mb-2">{t("signIn")}</h1>
          <p className="text-sm text-muted-foreground mb-8">{t("signInDescription")}</p>
          <LoginForm next={next} />
        </div>
      </main>
    </>
  )
}
