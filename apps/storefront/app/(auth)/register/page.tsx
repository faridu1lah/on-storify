import { redirect } from "next/navigation"
import { getTranslations } from "next-intl/server"
import { RegisterForm } from "@/components/auth/register-form"
import { getSessionUser } from "@/lib/auth"

export default async function RegisterPage() {
  const t = await getTranslations("auth")
  const user = await getSessionUser()
  if (user) {
    redirect("/account")
  }

  return (
    <>
      <main className="pt-24 min-h-[70vh]">
        <div className="mx-auto max-w-md px-6 py-16">
          <h1 className="font-serif text-3xl font-bold text-foreground mb-2">{t("createAccount")}</h1>
          <p className="text-sm text-muted-foreground mb-8">{t("createAccountDescription")}</p>
          <RegisterForm />
        </div>
      </main>
    </>
  )
}
