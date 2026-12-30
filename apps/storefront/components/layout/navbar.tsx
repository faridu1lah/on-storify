"use client"

import { useHydrated } from "@/hooks/use-hydrated"

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { ChevronDown, Heart, LayoutDashboard, LogOut, MapPin, Menu, Minus, Package, Plus, Search, ShoppingBag, User, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { CartSheet } from "@/components/cart-sheet"
import { SpotlightSearch } from "@/components/layout/spotlight-search"
import { useTranslations } from "next-intl"
import type { SiteLanguage } from "@/i18n/config"
import { getPublicCompanySettings, invalidatePublicCompanySettingsCache } from "@/lib/public-company-client"
import { getStoreCartBehavior } from "@/lib/cart-behavior"
import { useCart } from "@/lib/cart-context"
import { useSession } from "@/lib/session-context"
import type { PublicMenuItem } from "@/lib/services/menus.service"
import type { CartItem } from "@/lib/types"
import { getProductPrice, getProductStock } from "@/lib/product-price"
import { useFormatPrice } from "@/lib/store-settings-context"
import Image from "next/image"
import { firstAllowedAdminPath } from "@/lib/permissions"

function subscribeCart(notify: () => void) {
  window.addEventListener("cart-behavior-changed", notify)
  return () => window.removeEventListener("cart-behavior-changed", notify)
}

function normalizeInternalHref(rawHref: string, mounted: boolean): string {
  const trimmed = rawHref.trim()
  if (!trimmed) return "#"
  if (trimmed.startsWith("#")) return trimmed
  if (trimmed.startsWith("/")) return trimmed
  if (!mounted) return trimmed
  if (trimmed.startsWith("mailto:") || trimmed.startsWith("tel:")) return trimmed

  try {
    const parsed = new URL(trimmed)
    if (parsed.origin === window.location.origin) {
      return `${parsed.pathname}${parsed.search}${parsed.hash}` || "/"
    }
    return trimmed
  } catch {
    return trimmed.startsWith("./") || trimmed.startsWith("../") ? trimmed : `/${trimmed}`
  }
}


type NavMenuItem = PublicMenuItem

type PublicShopSettings = {
  name: string
  logoUrl: string | null
  defaultLanguage: SiteLanguage
}

export function Navbar({
  initialNavLinks,
  initialSpotlightLinks,
  initialShop,
}: {
  initialNavLinks: NavMenuItem[]
  initialSpotlightLinks: NavMenuItem[]
  initialShop: PublicShopSettings
}) {
  const formatPrice = useFormatPrice()
  const headerRef = useRef<HTMLElement | null>(null)
  const pathname = usePathname()
  const router = useRouter()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [cartOpen, setCartOpen] = useState(false)
  const [openDesktopMenuId, setOpenDesktopMenuId] = useState<string | null>(null)
  const [desktopMenuPosition, setDesktopMenuPosition] = useState<{ top: number; left: number } | null>(null)
  const mounted = useHydrated()
  const [searchOpen, setSearchOpen] = useState(false)
  const [shop, setShop] = useState<PublicShopSettings>(initialShop)
  const cartBehavior = useSyncExternalStore(subscribeCart, getStoreCartBehavior, () => "drawer")
  const [hasScrolled, setHasScrolled] = useState(false)
  const [cartTeaserItem, setCartTeaserItem] = useState<CartItem | null>(null)
  const [cartTeaserVersion, setCartTeaserVersion] = useState(0)
  const { items, itemCount, updateQuantity } = useCart()
  const { user } = useSession()
  const adminPath = user ? firstAllowedAdminPath(user) : null
  const closeDesktopMenuTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const cartTeaserTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const t = useTranslations()

  const hideNavbar =
    pathname === "/admin/pages/new" ||
    /^\/admin\/pages\/[^/]+\/edit$/.test(pathname) ||
    pathname === "/admin/products/new" ||
    /^\/admin\/products\/[^/]+\/edit$/.test(pathname)

  async function loadPublicShopSettings() {
    const settings = await getPublicCompanySettings()
    if (settings) {
      setShop({
        name: settings.name,
        logoUrl: settings.logoUrl ?? null,
        defaultLanguage: settings.defaultLanguage === "nl" ? "nl" : "en",
      })
    }
  }

  useEffect(() => {
    function handleScroll() {
      setHasScrolled(window.scrollY > 18)
    }

    handleScroll()
    window.addEventListener("scroll", handleScroll, { passive: true })
    return () => {
      window.removeEventListener("scroll", handleScroll)
    }
  }, [])

  const navLinks = useMemo(() => initialNavLinks.map((item) => ({
      ...item,
      href: normalizeInternalHref(item.href, mounted),
      children: (item.children ?? []).map((child) => ({
        ...child,
        href: normalizeInternalHref(child.href, mounted),
      })),
    })), [initialNavLinks, mounted])

  useEffect(() => {
    return () => {
      if (closeDesktopMenuTimeoutRef.current) {
        clearTimeout(closeDesktopMenuTimeoutRef.current)
      }
      if (cartTeaserTimeoutRef.current) clearTimeout(cartTeaserTimeoutRef.current)
    }
  }, [])

  useEffect(() => {
    function handleCartItemAdded(event: Event) {
      const item = (event as CustomEvent<CartItem>).detail
      if (!item) return
      setCartTeaserItem(item)
      setCartTeaserVersion((version) => version + 1)
      if (cartTeaserTimeoutRef.current) clearTimeout(cartTeaserTimeoutRef.current)
      cartTeaserTimeoutRef.current = setTimeout(() => setCartTeaserItem(null), 4500)
    }

    window.addEventListener("cart-item-added", handleCartItemAdded)
    return () => window.removeEventListener("cart-item-added", handleCartItemAdded)
  }, [])

  useEffect(() => {
    function handleCompanySettingsChanged() {
      invalidatePublicCompanySettingsCache()
      void loadPublicShopSettings()
    }

    window.addEventListener("company-settings-changed", handleCompanySettingsChanged)
    return () => {
      window.removeEventListener("company-settings-changed", handleCompanySettingsChanged)
    }
  }, [pathname])

  useEffect(() => {
    function handleOpenCartSheet() {
      if (getStoreCartBehavior() === "drawer") {
        setCartOpen(true)
      }
    }

    window.addEventListener("open-cart-sheet", handleOpenCartSheet)
    return () => {
      window.removeEventListener("open-cart-sheet", handleOpenCartSheet)
    }
  }, [])

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" })
    window.dispatchEvent(new Event("auth-changed"))
    router.push("/")
    router.refresh()
  }

  function handleCartClick() {
    if (getStoreCartBehavior() === "page") {
      router.push("/cart")
      return
    }
    setCartOpen(true)
  }

  function openDesktopMenu(menuId: string, triggerElement?: HTMLElement | null) {
    if (closeDesktopMenuTimeoutRef.current) {
      clearTimeout(closeDesktopMenuTimeoutRef.current)
      closeDesktopMenuTimeoutRef.current = null
    }
    if (triggerElement && headerRef.current) {
      const triggerRect = triggerElement.getBoundingClientRect()
      const headerRect = headerRef.current.getBoundingClientRect()
      setDesktopMenuPosition({
        top: headerRect.bottom,
        left: triggerRect.left,
      })
    }
    setOpenDesktopMenuId(menuId)
  }

  function scheduleDesktopMenuClose() {
    if (closeDesktopMenuTimeoutRef.current) {
      clearTimeout(closeDesktopMenuTimeoutRef.current)
    }
    closeDesktopMenuTimeoutRef.current = setTimeout(() => {
      setOpenDesktopMenuId(null)
      setDesktopMenuPosition(null)
      closeDesktopMenuTimeoutRef.current = null
    }, 320)
  }

  const userDisplayName = user?.name?.trim() || t("navbar.account")
  const isActiveHref = (href: string) => href !== "#" && (pathname === href || (href !== "/" && pathname.startsWith(`${href}/`)))
  const displayedCartTeaserItem = cartTeaserItem
    ? items.find((item) => item.product.id === cartTeaserItem.product.id && (item.variantId || "") === (cartTeaserItem.variantId || "")) ?? cartTeaserItem
    : null

  return (
      <>
        <header
          ref={headerRef}
          className={`fixed top-0 left-0 right-0 z-50 border-b border-border backdrop-blur-md transition-all duration-300 ${
            hasScrolled ? "bg-background/92 shadow-[0_10px_30px_rgba(26,18,16,0.08)]" : "bg-background/80"
          } ${hideNavbar ? "hidden" : ""}`}
        >
          <nav className={`mx-auto flex max-w-7xl items-center justify-between px-6 transition-all duration-300 lg:px-8 ${hasScrolled ? "py-2.5" : "py-4"}`}>
            <div className="order-3 ml-1 flex lg:hidden lg:order-none lg:ml-0">
              {mounted ? (
                <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
                    <SheetTrigger asChild>
                      <Button variant="ghost" size="icon" className="text-foreground" aria-label={t("navbar.openMenu")}>
                        <Menu className="h-5 w-5" />
                      </Button>
                    </SheetTrigger>
                <SheetContent
                  side="left"
                  className="h-dvh w-[88vw] max-w-[420px] border-r border-border/60 bg-background p-0 shadow-2xl [&>button]:hidden"
                >
                  <SheetTitle className="sr-only">{t("navbar.navigationMenu")}</SheetTitle>
                  <div className="flex h-full flex-col">
                    <div className={`flex shrink-0 items-center justify-between gap-3 border-b border-border/60 px-5 transition-all duration-300 ${hasScrolled ? "h-[52px]" : "h-[72px]"}`}>
                      <Link href="/" className="inline-flex min-w-0 items-center" onClick={() => setMobileOpen(false)}>
                        {shop.logoUrl ? (
                          <Image unoptimized={!shop.logoUrl.startsWith("/api/uploads/") && !shop.logoUrl.startsWith("/images/")} width={180} height={60} src={shop.logoUrl} alt={`${shop.name} logo`} className={`w-auto object-contain transition-all duration-300 ${hasScrolled ? "h-8" : "h-10"}`} />
                        ) : (
                          <span className={`truncate font-serif font-bold tracking-tight text-foreground transition-all duration-300 ${hasScrolled ? "text-xl" : "text-2xl"}`}>{shop.name}</span>
                        )}
                      </Link>
                      <SheetClose asChild>
                        <Button variant="ghost" size="icon" className="h-10 w-10 shrink-0 rounded-full bg-secondary/70 text-foreground hover:bg-secondary" aria-label={t("navbar.closeMenu")}>
                          <X className="h-5 w-5" />
                        </Button>
                      </SheetClose>
                    </div>

                    <div className="flex-1 overflow-y-auto px-3 py-5">
                      <div className="mb-6">
                      <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">{t("navbar.menu")}</p>
                      {navLinks.map((link) => (
                        <div key={link.id}>
                          <Link
                            href={link.href}
                            className={`flex min-h-12 items-center rounded-xl px-3.5 py-3 text-[15px] font-medium transition-colors ${isActiveHref(link.href) ? "bg-primary/10 text-primary" : "text-foreground hover:bg-secondary/80"}`}
                            onClick={() => setMobileOpen(false)}
                          >
                            {link.label}
                          </Link>
                          {link.children.length > 0 ? (
                            <div className="mb-1 ml-[22px] flex flex-col border-l border-border/70 pl-3">
                              {link.children.map((child) => (
                                <Link
                                  key={child.id}
                                  href={child.href}
                                  className={`rounded-lg px-3 py-2 text-sm transition-colors ${isActiveHref(child.href) ? "font-medium text-primary" : "text-muted-foreground hover:bg-secondary hover:text-foreground"}`}
                                  onClick={() => setMobileOpen(false)}
                                >
                                  {child.label}
                                </Link>
                              ))}
                            </div>
                          ) : null}
                        </div>
                      ))}
                      {navLinks.length === 0 && user?.role === "admin" ? (
                        <Link
                          href="/admin/menus"
                          className="flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium text-primary transition-colors hover:bg-secondary"
                          onClick={() => setMobileOpen(false)}
                        >
                          <span>{t("navbar.noHeaderMenuYet")}</span>
                          <span>{t("navbar.manageMenus")}</span>
                        </Link>
                      ) : null}
                      </div>

                      <div className="border-t border-border/60 pt-5">
                        <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">{t("navbar.account")}</p>
                        {user ? (
                          <div className="mb-3 flex items-center gap-3 rounded-xl bg-secondary/60 px-3.5 py-3">
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold uppercase text-primary-foreground">{userDisplayName.charAt(0)}</span>
                            <div className="min-w-0">
                              <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-muted-foreground">{t("navbar.signedInAs")}</p>
                              <p className="truncate text-sm font-semibold text-foreground">{userDisplayName}</p>
                            </div>
                          </div>
                        ) : null}
                        <Link
                          href="/cart"
                          className={`flex min-h-12 items-center justify-between rounded-xl px-3.5 py-3 text-[15px] font-medium transition-colors ${isActiveHref("/cart") ? "bg-primary/10 text-primary" : "text-foreground hover:bg-secondary/80"}`}
                          onClick={() => setMobileOpen(false)}
                        >
                          <span className="inline-flex items-center gap-2.5">
                            <ShoppingBag className="h-[18px] w-[18px] text-muted-foreground" />
                            {t("navbar.cart")}
                          </span>
                          <span className="inline-flex min-w-6 items-center justify-center rounded-full bg-primary px-2 py-0.5 text-xs font-bold text-primary-foreground">
                            {itemCount}
                          </span>
                        </Link>
                        {user ? (
                          <>
                            {adminPath ? (
                              <Link
                                href={adminPath}
                                className="flex min-h-12 items-center gap-3 rounded-xl px-3.5 py-3 text-[15px] font-medium text-foreground transition-colors hover:bg-secondary/80 hover:text-primary"
                                onClick={() => setMobileOpen(false)}
                              >
                                <LayoutDashboard className="h-4 w-4 text-muted-foreground" />
                                Admin dashboard
                              </Link>
                            ) : null}
                            <Link
                              href="/account/orders"
                              className="flex min-h-12 items-center gap-3 rounded-xl px-3.5 py-3 text-[15px] font-medium text-foreground transition-colors hover:bg-secondary/80 hover:text-primary"
                              onClick={() => setMobileOpen(false)}
                            >
                              <Package className="h-4 w-4 text-muted-foreground" />
                              {t("navbar.orders")}
                            </Link>
                            <Link
                              href="/account/wishlist"
                              className="flex min-h-12 items-center gap-3 rounded-xl px-3.5 py-3 text-[15px] font-medium text-foreground transition-colors hover:bg-secondary/80 hover:text-primary"
                              onClick={() => setMobileOpen(false)}
                            >
                              <Heart className="h-4 w-4 text-muted-foreground" />
                              {t("navbar.wishlist")}
                            </Link>
                            <Link
                              href="/account/addresses"
                              className="flex min-h-12 items-center gap-3 rounded-xl px-3.5 py-3 text-[15px] font-medium text-foreground transition-colors hover:bg-secondary/80 hover:text-primary"
                              onClick={() => setMobileOpen(false)}
                            >
                              <MapPin className="h-4 w-4 text-muted-foreground" />
                              {t("navbar.addresses")}
                            </Link>
                            <Link
                              href="/account/profile"
                              className="flex min-h-12 items-center gap-3 rounded-xl px-3.5 py-3 text-[15px] font-medium text-foreground transition-colors hover:bg-secondary/80 hover:text-primary"
                              onClick={() => setMobileOpen(false)}
                            >
                              <User className="h-4 w-4 text-muted-foreground" />
                              {t("navbar.profile")}
                            </Link>
                            <button
                              onClick={() => { setMobileOpen(false); void handleLogout() }}
                              className="mt-2 flex min-h-12 w-full items-center gap-3 border-t border-border/60 px-3.5 pt-4 text-left text-[15px] font-medium text-muted-foreground transition-colors hover:text-destructive"
                            >
                              <LogOut className="h-4 w-4 text-muted-foreground" />
                              {t("navbar.logout")}
                            </button>
                          </>
                        ) : (
                          <Link
                            href="/login"
                            className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-base font-medium text-foreground transition-colors hover:bg-secondary hover:text-primary"
                            onClick={() => setMobileOpen(false)}
                          >
                            <User className="h-4 w-4 text-muted-foreground" />
                            {t("navbar.signIn")}
                          </Link>
                        )}
                      </div>
                    </div>
                  </div>
                    </SheetContent>
                  </Sheet>
              ) : (
                  <Button variant="ghost" size="icon" className="text-foreground" aria-label={t("navbar.openMenu")} disabled>
                    <Menu className="h-5 w-5" />
                  </Button>
              )}
            </div>

            <Link href="/" className={`order-1 font-serif font-bold tracking-tight text-foreground transition-all duration-300 lg:order-none ${hasScrolled ? "text-lg lg:text-xl" : "text-xl lg:text-2xl"}`}>
              {shop.logoUrl ? (
                  <span className={`relative inline-block align-middle transition-all duration-300 ${hasScrolled ? "h-8 w-36" : "h-10 w-45"}`}>
                    <Image
                      src={shop.logoUrl}
                      alt={`${shop.name} logo`}
                      preload
                      fill
                      sizes={hasScrolled ? "144px" : "180px"}
                      className="object-contain object-left"
                    />
                  </span>
              ) : (
                  shop.name
              )}
            </Link>

            <div className="hidden lg:flex lg:items-center lg:gap-6">
              {navLinks.map((link) => (
                  <div
                    key={link.id}
                    className="relative"
                    onMouseEnter={(e) => {
                      if (link.children.length > 0) openDesktopMenu(link.id, e.currentTarget)
                    }}
                    onMouseLeave={() => {
                      if (link.children.length > 0) scheduleDesktopMenuClose()
                    }}
                  >
                    <Link
                      href={link.href}
                      className={`inline-flex items-center gap-1.5 font-medium uppercase tracking-widest text-muted-foreground transition-all hover:text-primary ${hasScrolled ? "text-xs" : "text-sm"}`}
                    >
                      {link.label}
                      {link.children.length > 0 ? <ChevronDown className="h-3.5 w-3.5" /> : null}
                    </Link>
                    {link.children.length > 0 ? (
                          <div
                            className={`fixed z-50 min-w-52 rounded-md border border-border bg-card py-1 shadow-md transition ${
                              openDesktopMenuId === link.id ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0"
                            }`}
                            style={desktopMenuPosition ? { top: desktopMenuPosition.top, left: desktopMenuPosition.left } : undefined}
                            onMouseEnter={() => openDesktopMenu(link.id)}
                            onMouseLeave={scheduleDesktopMenuClose}
                          >
                          {link.children.map((child) => (
                              <Link
                                  key={child.id}
                                  href={child.href}
                                  className="block w-full px-4 py-2.5 text-sm text-muted-foreground transition hover:bg-secondary hover:text-foreground"
                              >
                                {child.label}
                              </Link>
                          ))}
                          </div>
                    ) : null}
                  </div>
              ))}
              {navLinks.length === 0 && user?.role === "admin" ? (
                <Link href="/admin/menus" className="text-sm font-medium uppercase tracking-widest text-primary transition-colors hover:text-primary/80">
                  {t("navbar.setUpMenu")}
                </Link>
              ) : null}
            </div>

            <div className="order-2 ml-auto flex items-center gap-1 lg:order-none lg:ml-0 lg:gap-2">
              <Button variant="ghost" size="icon" className="text-foreground" aria-label={t("navbar.search")} onClick={() => setSearchOpen(true)}>
                <Search className="h-5 w-5" />
              </Button>
              {user ? (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" className="order-3 hidden h-9 items-center gap-2 px-3 text-foreground sm:inline-flex">
                      <User className="h-4 w-4" />
                      <span className="max-w-28 truncate text-sm">{userDisplayName}</span>
                      <ChevronDown className="h-4 w-4 text-muted-foreground" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-56">
                    <DropdownMenuLabel className="truncate">{userDisplayName}</DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    {adminPath ? (
                      <DropdownMenuItem asChild className="cursor-pointer">
                        <Link href={adminPath}><LayoutDashboard className="h-4 w-4" />{t("navbar.adminDashboard")}</Link>
                      </DropdownMenuItem>
                    ) : null}
                    <DropdownMenuItem asChild className="cursor-pointer">
                      <Link href="/account/orders"><Package className="h-4 w-4" />{t("navbar.orders")}</Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild className="cursor-pointer">
                      <Link href="/account/wishlist"><Heart className="h-4 w-4" />{t("navbar.wishlist")}</Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild className="cursor-pointer">
                      <Link href="/account/addresses"><MapPin className="h-4 w-4" />{t("navbar.addresses")}</Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild className="cursor-pointer">
                      <Link href="/account/profile"><User className="h-4 w-4" />{t("navbar.profile")}</Link>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem className="cursor-pointer" onSelect={() => void handleLogout()}>
                      <LogOut className="h-4 w-4" />
                      {t("navbar.logout")}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              ) : (
                <Button variant="ghost" size="icon" className="order-3 hidden text-foreground sm:flex" aria-label={t("navbar.account")} asChild>
                  <Link href="/login">
                    <User className="h-5 w-5" />
                  </Link>
                </Button>
              )}
              <div className="relative order-2">
                <Button variant="ghost" size="icon" className="relative text-foreground" aria-label={t("navbar.cart")} onClick={handleCartClick}>
                  <ShoppingBag className="h-5 w-5" />
                  <span className="absolute -top-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground">
                    {itemCount}
                  </span>
                </Button>
                {cartTeaserItem ? (
                  <div key={cartTeaserVersion} className="animate-in fade-in-0 zoom-in-95 slide-in-from-top-2 absolute -right-11 top-full z-50 mt-2 w-[calc(100vw-2rem)] max-w-[22rem] origin-top-right rounded-xl border border-border bg-background p-3 shadow-xl duration-300 sm:right-0">
                    <div className="flex gap-3">
                      <div className="relative h-16 w-14 shrink-0 overflow-hidden rounded-md bg-secondary">
                        <Image src={cartTeaserItem.product.images[0]} alt={cartTeaserItem.product.name} fill className="object-cover" sizes="56px" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">{cartTeaserItem.product.name}</p>
                        {cartTeaserItem.variantLabel ? <p className="truncate text-xs text-muted-foreground">{cartTeaserItem.variantLabel}</p> : null}
                        <p className="mt-1 text-sm font-medium">{displayedCartTeaserItem?.quantity ?? cartTeaserItem.quantity} × {formatPrice(getProductPrice(cartTeaserItem.product, cartTeaserItem.variantId))}</p>
                      </div>
                      <button type="button" className="self-start text-muted-foreground hover:text-foreground" onClick={() => setCartTeaserItem(null)} aria-label={t("checkout.close")}>
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="mt-3 flex items-center justify-between gap-3">
                      <div className="flex items-center rounded-md border border-border">
                        <button
                          type="button"
                          className="flex h-8 w-8 items-center justify-center hover:bg-secondary"
                          aria-label={t("cart.decrease")}
                          onClick={() => {
                            const quantity = displayedCartTeaserItem?.quantity ?? cartTeaserItem.quantity
                            updateQuantity(cartTeaserItem.product.id, cartTeaserItem.variantId ?? "", cartTeaserItem.variantLabel, quantity - 1)
                            if (quantity <= 1) setCartTeaserItem(null)
                          }}
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="flex h-8 min-w-8 items-center justify-center border-x border-border px-2 text-xs font-medium">
                          {displayedCartTeaserItem?.quantity ?? cartTeaserItem.quantity}
                        </span>
                        <button
                          type="button"
                          className="flex h-8 w-8 items-center justify-center hover:bg-secondary disabled:opacity-40"
                          aria-label={t("cart.increase")}
                          disabled={(displayedCartTeaserItem?.quantity ?? cartTeaserItem.quantity) >= getProductStock(cartTeaserItem.product, cartTeaserItem.variantId)}
                          onClick={() => {
                            const quantity = displayedCartTeaserItem?.quantity ?? cartTeaserItem.quantity
                            updateQuantity(cartTeaserItem.product.id, cartTeaserItem.variantId ?? "", cartTeaserItem.variantLabel, quantity + 1)
                          }}
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <Button asChild size="sm">
                        <Link href="/checkout" onClick={() => setCartTeaserItem(null)}>{t("cart.goCheckout")}</Link>
                      </Button>
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          </nav>
        </header>

      {!hideNavbar ? <SpotlightSearch open={searchOpen} onOpenChange={setSearchOpen} quickLinks={initialSpotlightLinks} /> : null}
      {!hideNavbar && mounted && cartBehavior === "drawer" ? <CartSheet open={cartOpen} onOpenChange={setCartOpen} /> : null}
      </>
  )
}
