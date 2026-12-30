"use client"

import Link from "next/link"
import Image from "next/image"
import { usePathname } from "next/navigation"
import { BarChart3, Boxes, ChevronDown, FolderTree, ListTree, Menu, MessageSquareMore, Package2, PanelLeftClose, PanelLeftOpen, Pencil, Percent, Plug, Settings, ShoppingCart, Store, Truck, UserCog, Users } from "lucide-react"
import { useTranslations } from "next-intl"
import { Button } from "@/components/ui/button"
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { useSession } from "@/lib/session-context"
import { hasScope, type EmployeeScope } from "@/lib/permissions"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"

const adminNavItems = [
  { href: "/admin/overview", label: "dashboard", icon: BarChart3, scope: "overview.read" },
  { href: "/admin/collections", label: "collections", icon: FolderTree, scope: "collections.read" },
  { href: "/admin/products", label: "products", icon: Boxes, scope: "products.read" },
  { href: "/admin/product-options", label: "productOptions", icon: ListTree, scope: "products.read" },
  { href: "/admin/orders", label: "orders", icon: ShoppingCart, scope: "orders.read" },
  { href: "/admin/reviews", label: "reviews", icon: MessageSquareMore, scope: "reviews.read" },
  { href: "/admin/customers", label: "customers", icon: Users, scope: "customers.read" },
  { href: "/admin/employees", label: "employees", icon: UserCog, scope: "overview.read" },
  { href: "/admin/pages", label: "pages", icon: Pencil, scope: "pages.read" },
  { href: "/admin/discounts", label: "discounts", icon: Percent, scope: "discounts.read" },
  { href: "/admin/shipping", label: "shipping", icon: Truck, scope: "shipping.read" },
  { href: "/admin/menus", label: "menus", icon: FolderTree, scope: "menus.read" },
  { href: "/admin/media", label: "media", icon: Package2, scope: "media.read" },
  { href: "/admin/add-ons", label: "addOns", icon: Plug, scope: "addons.read" },
  { href: "/admin/settings", label: "settings", icon: Settings, scope: "settings.read" },
] as const

const navGroups = [
  { label: "catalog", paths: ["/admin/collections", "/admin/products", "/admin/product-options", "/admin/media"] },
  { label: "sales", paths: ["/admin/orders", "/admin/reviews", "/admin/customers", "/admin/discounts", "/admin/shipping"] },
  { label: "content", paths: ["/admin/pages", "/admin/menus"] },
  { label: "administration", paths: ["/admin/employees", "/admin/add-ons", "/admin/settings"] },
] as const

function isActivePath(pathname: string, href: string) {
  if (href === "/admin/overview") {
    return pathname === "/admin" || pathname === href
  }

  return pathname === href || pathname.startsWith(`${href}/`)
}

export function AdminNav({ shopName, logoUrl, collapsed, onToggle }: { shopName: string; logoUrl: string | null; collapsed: boolean; onToggle: () => void }) {
  const pathname = usePathname()
  const ta = useTranslations("admin")
  const { user } = useSession()
  const visibleItems = adminNavItems.filter((item) => user && (item.href === "/admin/employees" ? user.role === "admin" : hasScope({ role: user.role, scopes: user.scopes }, item.scope as EmployeeScope)))

  return (
    <aside className="hidden min-w-0 bg-card lg:flex lg:h-full lg:flex-col lg:overflow-y-auto lg:border-r">
      <div className={`flex h-16 shrink-0 items-center border-b ${collapsed ? "justify-center px-2" : "gap-2 px-5"}`}>
        {!collapsed && <Link href="/admin/overview" className="flex min-w-0 flex-1 items-center gap-3">
        {logoUrl ? (
          <span className="relative h-9 max-w-48 flex-1 lg:h-10"><Image src={logoUrl} alt={shopName} fill className="object-contain object-left" sizes="192px" priority /></span>
        ) : (
          <>
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm"><Store className="h-5 w-5" /></span>
            <span className="hidden truncate text-lg font-bold tracking-tight lg:block">{shopName}</span>
          </>
        )}
        </Link>}
        <Button type="button" variant="ghost" size="icon-sm" onClick={onToggle} aria-label={collapsed ? "Expand navigation" : "Collapse navigation"} title={collapsed ? "Expand navigation" : "Collapse navigation"}>
          {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
        </Button>
      </div>

      <nav className={`mt-3 flex-1 space-y-1 overflow-y-auto pb-5 ${collapsed ? "px-2" : "px-5"}`}>
        {collapsed ? visibleItems.map((item) => <Link key={item.href} href={item.href} title={ta(item.label)} aria-label={ta(item.label)} className={`flex w-full shrink-0 items-center justify-center rounded-xl px-2 py-2.5 text-sm font-medium transition ${isActivePath(pathname, item.href) ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}><item.icon className="h-5 w-5 shrink-0" /></Link>) : <>
          {visibleItems.filter((item) => item.href === "/admin/overview").map((item) => <Link key={item.href} href={item.href} className={`mb-1 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${isActivePath(pathname, item.href) ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}><item.icon className="h-5 w-5 shrink-0" />{ta(item.label)}</Link>)}
          {navGroups.map((group) => {
          const items = visibleItems.filter((item) => (group.paths as readonly string[]).includes(item.href))
          if (!items.length) return null
          return <Collapsible key={group.label} defaultOpen className="group/nav-group">
            <CollapsibleTrigger className="flex w-full items-center justify-between px-3 py-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground hover:text-foreground">{ta(group.label)}<ChevronDown className="h-4 w-4 transition-transform group-data-[state=closed]/nav-group:-rotate-90" /></CollapsibleTrigger>
            <CollapsibleContent className="space-y-1">{items.map((item) => <Link key={item.href} href={item.href} className={`flex w-full shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${isActivePath(pathname, item.href) ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}><item.icon className="h-5 w-5 shrink-0" />{ta(item.label)}</Link>)}</CollapsibleContent>
          </Collapsible>
        })}</>}
      </nav>
    </aside>
  )
}

export function MobileAdminNav({ shopName, logoUrl }: { shopName: string; logoUrl: string | null }) {
  const pathname = usePathname()
  const ta = useTranslations("admin")
  const { user } = useSession()
  const visibleItems = adminNavItems.filter((item) => user && (item.href === "/admin/employees" ? user.role === "admin" : hasScope({ role: user.role, scopes: user.scopes }, item.scope as EmployeeScope)))

  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button variant="outline" size="icon-sm" className="shrink-0 lg:hidden" aria-label={ta("openNavigation")}><Menu className="h-4 w-4" /></Button>
      </SheetTrigger>
      <SheetContent side="left" className="w-[280px] p-0 [&>button:last-child]:top-6">
        <SheetTitle className="sr-only">{ta("adminNavigation")}</SheetTitle>
        <div className="flex h-16 items-center border-b px-5">
          {logoUrl ? (
            <span className="relative h-10 w-full max-w-48"><Image src={logoUrl} alt={shopName} fill className="object-contain object-left" sizes="192px" /></span>
          ) : (
            <div className="flex min-w-0 items-center gap-3"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground"><Store className="h-5 w-5" /></span><span className="truncate text-lg font-bold">{shopName}</span></div>
          )}
        </div>
        <nav className="space-y-1 overflow-y-auto p-4">
          {visibleItems.filter((item) => item.href === "/admin/overview").map((item) => <SheetClose asChild key={item.href}><Link href={item.href} className={`mb-1 flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium ${isActivePath(pathname, item.href) ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted"}`}><item.icon className="h-4 w-4" />{ta(item.label)}</Link></SheetClose>)}
          {navGroups.map((group) => {
            const items = visibleItems.filter((item) => (group.paths as readonly string[]).includes(item.href))
            if (!items.length) return null
            return <Collapsible key={group.label} defaultOpen className="group/mobile-nav-group">
              <CollapsibleTrigger className="flex w-full items-center justify-between px-3 py-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{ta(group.label)}<ChevronDown className="h-4 w-4 transition-transform group-data-[state=closed]/mobile-nav-group:-rotate-90" /></CollapsibleTrigger>
              <CollapsibleContent className="space-y-1">{items.map((item) => <SheetClose asChild key={item.href}><Link href={item.href} className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${isActivePath(pathname, item.href) ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}><item.icon className="h-4 w-4 shrink-0" />{ta(item.label)}</Link></SheetClose>)}</CollapsibleContent>
            </Collapsible>
          })}
        </nav>
      </SheetContent>
    </Sheet>
  )
}
