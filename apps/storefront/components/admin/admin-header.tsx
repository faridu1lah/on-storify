"use client"

import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { Bell, ExternalLink, LogOut, Plus, User } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useTranslations } from "next-intl"
import { useSession } from "@/lib/session-context"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { MobileAdminNav } from "@/components/admin/admin-nav"
import { hasScope, type EmployeeScope } from "@/lib/permissions"

const headerSections = ["overview", "collections", "products", "product-options", "orders", "customers", "pages", "discounts", "shipping", "menus", "media", "add-ons", "settings", "setup", "employees"] as const

type HeaderSection = (typeof headerSections)[number]

function isHeaderSection(value: string): value is HeaderSection {
  return headerSections.includes(value as HeaderSection)
}

const createLabels = {
  pages: "newPage",
  products: "newProduct",
  "product-options": "newOption",
  collections: "newCollection",
  customers: "addCustomer",
  employees: "addUser",
  shipping: "newShippingMethod",
  menus: "newMenu",
  discounts: "newDiscount",
  media: "uploadMedia",
  "add-ons": "newAddOn",
} as const

const writeScopes: Record<string, EmployeeScope> = {
  collections: "collections.write", products: "products.write", "product-options": "products.write",
  customers: "customers.write",
  employees: "overview.read",
  pages: "pages.write", discounts: "discounts.write", shipping: "shipping.write", menus: "menus.write",
  media: "media.write", "add-ons": "addons.write",
} as const

const createLinks: Record<string, string> = {
  pages: "/admin/pages/new",
  products: "/admin/products/new",
} as const

const createSections = new Set(["pages", "products", "product-options", "collections", "customers", "employees", "discounts", "shipping", "menus", "media", "add-ons"])

export function AdminHeader({ shopName, logoUrl }: { shopName: string; logoUrl: string | null }) {
  const pathname = usePathname()
  const router = useRouter()
  const { user } = useSession()
  const ta = useTranslations("admin")
  const requestedSection = pathname.split("/")[2] || "overview"
  const section = isHeaderSection(requestedSection) ? requestedSection : "overview"
  const createLabel = createLabels[section as keyof typeof createLabels] || "addValue"
  const initials = (user?.name || "A")
    .split(/\s+/)
    .map((part: string) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase()
  const canCreate = Boolean(user && writeScopes[section] && hasScope({ role: user.role, scopes: user.scopes }, writeScopes[section]))

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" })
    window.dispatchEvent(new Event("auth-changed"))
    router.push("/")
    router.refresh()
  }

  return (
    <header className="flex min-h-16 shrink-0 items-center gap-3 border-b bg-card px-4 sm:px-5 lg:px-6">
      <MobileAdminNav shopName={shopName} logoUrl={logoUrl} />
      <div className="flex min-w-0 flex-1 items-center gap-3">
        {canCreate && pathname === `/admin/${section}` && createSections.has(section) ? (
          createLinks[section] ? (
            <Button asChild size="icon-sm" aria-label={ta(createLabel)}>
              <Link href={createLinks[section]}><Plus className="h-4 w-4" /></Link>
            </Button>
          ) : (
            <Button size="icon-sm" aria-label={ta(createLabel)} onClick={() => window.dispatchEvent(new CustomEvent("admin:create", { detail: section }))}>
              <Plus className="h-4 w-4" />
            </Button>
          )
        ) : null}
        <h1 className="truncate text-lg font-semibold tracking-tight">{ta(`header.${section}`)}</h1>
      </div>

      <Link href="/" target="_blank" className="hidden rounded-lg border p-2 text-muted-foreground transition hover:bg-muted hover:text-foreground sm:block" aria-label={ta("viewStore")}>
        <ExternalLink className="h-4 w-4" />
      </Link>
      <button className="relative rounded-lg border p-2 text-muted-foreground transition hover:bg-muted hover:text-foreground" aria-label={ta("notifications")}>
        <Bell className="h-4 w-4" />
        <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-primary" />
      </button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button className="flex h-9 w-9 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground outline-none ring-offset-2 transition hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring" aria-label={ta("openAccountMenu")}>
            {initials}
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          <DropdownMenuLabel className="truncate">{user?.name || ta("administrator")}</DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link href="/account" className="cursor-pointer"><User className="h-4 w-4" /> {ta("account")}</Link>
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => void handleLogout()} className="cursor-pointer text-destructive focus:text-destructive">
            <LogOut className="h-4 w-4" /> {ta("logOut")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  )
}
