"use client"

import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { Heart, LogOut, MapPin, Package, ShieldCheck } from "lucide-react"
import { useSession } from "@/lib/session-context"
import { cn } from "@/lib/utils"
import { useTranslations } from "next-intl"

const accountNav = [
  { label: "Orders", href: "/account/orders", icon: Package },
  { label: "Wishlist", href: "/account/wishlist", icon: Heart },
  { label: "Addresses", href: "/account/addresses", icon: MapPin },
  { label: "Profile", href: "/account/profile", icon: ShieldCheck },
]

export function AccountLayoutClient({ children }: { children: React.ReactNode }) {
  const t = useTranslations()
  const pathname = usePathname()
  const router = useRouter()
  const { user } = useSession()
  const name = user?.name?.trim() || t("account.customer")

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" })
    window.dispatchEvent(new Event("auth-changed"))
    router.push("/")
    router.refresh()
  }

  return (
    <>
      <main className="pt-18">
        <div className="mx-auto max-w-7xl px-5 py-8 sm:px-6 lg:px-8 lg:py-10">
          <header className="mb-7 border-b border-border pb-5">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">{t("account.myAccount")}</h1>
            <p className="mt-1 text-sm text-muted-foreground">{name}</p>
          </header>

          <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:gap-10">
            <aside className="hidden w-52 shrink-0 lg:block">
              <nav className="flex flex-col gap-1" aria-label={t("account.account")}>
                {accountNav.map((item) => {
                  const isActive = pathname === item.href
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      prefetch={false}
                      className={cn(
                        "flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-colors",
                        isActive
                          ? "bg-primary/10 text-primary"
                          : "text-muted-foreground hover:text-foreground hover:bg-secondary"
                      )}
                    >
                      <item.icon className="h-4 w-4" />
                      {t(`account.${item.label.toLowerCase()}` as "account.orders")}
                    </Link>
                  )
                })}
                <div className="my-3 border-t border-border" />
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left text-sm font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                >
                  <LogOut className="h-4 w-4" />
                  {t("navbar.logout")}
                </button>
              </nav>
            </aside>

            <nav className="flex gap-1 overflow-x-auto border-b border-border pb-3 lg:hidden" aria-label={t("account.account")}>
              {accountNav.map((item) => {
                const isActive = pathname === item.href
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    prefetch={false}
                    className={cn(
                      "flex items-center gap-2 px-4 py-2 text-sm font-medium whitespace-nowrap rounded-md transition-colors",
                      isActive
                        ? "bg-primary/10 text-primary"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    <item.icon className="h-4 w-4" />
                    {t(`account.${item.label.toLowerCase()}` as "account.orders")}
                  </Link>
                )
              })}
            </nav>

            <div className="min-w-0 flex-1">{children}</div>
          </div>
        </div>
      </main>
    </>
  )
}
