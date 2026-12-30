import "server-only"

import { getAdminShippingRules, saveSetupShipping } from "@/lib/services/shipping-rules.service"
import type { SetupRate } from "@/lib/setup-shipping"
import { query } from "@/lib/db"
import { getCompanySettings, saveCompanySettings, type CompanySettings, type CompanySettingsInput } from "@/lib/services/company.service"
import { ensureSeededDefaultMenus, getAdminMenus, saveMenus, type AdminMenu, type SaveMenuInput } from "@/lib/services/menus.service"
import { ensureSeededHomePages, getActiveHomePage, getAdminPages, setActiveHomePage } from "@/lib/services/pages.service"

type ShopSetupRow = {
  completed_at: string | null
  completed_by: string | null
}

export type SetupTask = {
  id: string
  label: string
  completed: boolean
}

export type ShopSetupStatus = {
  wizardCompleted: boolean
  completedAt: string | null
  completedBy: string | null
  tasks: SetupTask[]
}

export type SetupMenuLink = {
  id: string
  label: string
  href: string
}

export type SetupFooterSection = {
  id: string
  label: string
  href: string
  links: SetupMenuLink[]
}

const SHOP_SETUP_ROW_ID = 1

async function getShopSetupRow(): Promise<ShopSetupRow | null> {
  const result = await query<ShopSetupRow>(
    `SELECT completed_at, completed_by
     FROM shop_setup
     WHERE id = $1
     LIMIT 1`,
    [SHOP_SETUP_ROW_ID]
  )

  return result.rows[0] ?? null
}

function resolveMenuHref(item: {
  linkType: "custom" | "page" | "collection"
  href: string
  pageSlug: string | null
  collectionSlug: string | null
}) {
  if (item.linkType === "page" && item.pageSlug) return `/${item.pageSlug}`
  if (item.linkType === "collection" && item.collectionSlug) return `/collections/${item.collectionSlug}`
  return item.href.trim()
}

function preserveMenuTarget(
  href: string,
  existingItem: AdminMenu["items"][number] | undefined
): Pick<SaveMenuInput["items"][number], "linkType" | "href" | "pageSlug" | "collectionSlug"> {
  const normalizedHref = href.trim()

  if (existingItem && resolveMenuHref(existingItem) === normalizedHref) {
    return {
      linkType: existingItem.linkType,
      href: existingItem.href,
      pageSlug: existingItem.pageSlug,
      collectionSlug: existingItem.collectionSlug,
    }
  }

  return {
    linkType: "custom",
    href: normalizedHref,
  }
}

function toSetupMenus(menus: AdminMenu[]) {
  const headerMenu = menus.find((menu) => menu.placement === "header")
  const footerMenu = menus.find((menu) => menu.placement === "footer")

  const headerMenuItems: SetupMenuLink[] = (headerMenu?.items ?? [])
    .filter((item) => item.parentId === null)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((item) => ({
      id: item.id,
      label: item.label,
      href: resolveMenuHref(item),
    }))

  const footerRootItems = (footerMenu?.items ?? [])
    .filter((item) => item.parentId === null)
    .sort((a, b) => a.sortOrder - b.sortOrder)

  const footerSections: SetupFooterSection[] = footerRootItems.map((root) => ({
    id: root.id,
    label: root.label,
    href: resolveMenuHref(root),
    links: (footerMenu?.items ?? [])
      .filter((item) => item.parentId === root.id)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((item) => ({
        id: item.id,
        label: item.label,
        href: resolveMenuHref(item),
      })),
  }))

  return { headerMenuItems, footerSections }
}

async function saveSetupMenus(input: {
  headerMenuItems: Array<{ id?: string; label: string; href: string }>
  footerSections: Array<{
    id?: string
    label: string
    href?: string
    links: Array<{ id?: string; label: string; href: string }>
  }>
}) {
  const existingMenus = await getAdminMenus()
  const preservedMenus = existingMenus.filter((menu) => menu.placement !== "header" && menu.placement !== "footer")
  const existingHeaderMenu = existingMenus.find((menu) => menu.placement === "header")
  const existingFooterMenu = existingMenus.find((menu) => menu.placement === "footer")

  const headerMenu: SaveMenuInput = {
    id: existingHeaderMenu?.id,
    name: existingHeaderMenu?.name || "Header navigation",
    placement: "header",
    items: input.headerMenuItems.map((item, index) => ({
      id: item.id,
      label: item.label.trim(),
      ...preserveMenuTarget(
        item.href,
        existingHeaderMenu?.items.find((existingItem) => existingItem.id === item.id)
      ),
      sortOrder: index,
      isActive: true,
    })),
  }

  const footerItems: SaveMenuInput["items"] = []
  input.footerSections.forEach((section, sectionIndex) => {
    const sectionId = section.id || `setup-footer-section-${sectionIndex}`
    footerItems.push({
      id: sectionId,
      label: section.label.trim(),
      ...preserveMenuTarget(
        section.href || "",
        existingFooterMenu?.items.find((existingItem) => existingItem.id === section.id)
      ),
      sortOrder: sectionIndex,
      isActive: true,
    })

    section.links.forEach((link, linkIndex) => {
      footerItems.push({
        id: link.id,
        label: link.label.trim(),
        ...preserveMenuTarget(
          link.href,
          existingFooterMenu?.items.find((existingItem) => existingItem.id === link.id)
        ),
        parentId: sectionId,
        sortOrder: linkIndex,
        isActive: true,
      })
    })
  })

  const footerMenu: SaveMenuInput = {
    id: existingFooterMenu?.id,
    name: existingFooterMenu?.name || "Footer navigation",
    placement: "footer",
    items: footerItems,
  }

  await saveMenus([...preservedMenus, headerMenu, footerMenu])
}

export async function getShopSetupStatus(): Promise<ShopSetupStatus> {
  const [row, settings, pages, activeHomePage, menus] = await Promise.all([
    getShopSetupRow(),
    getCompanySettings({ fresh: true }),
    getAdminPages(),
    getActiveHomePage(),
    ensureSeededDefaultMenus(),
  ])

  const starterHomeSlugs = new Set(["classic-home", "editorial-home", "brand-story-home"])
  const seededPages = pages.filter((page) => starterHomeSlugs.has(page.slug))
  const hasHeaderMenu = menus.some((menu) => menu.placement === "header" && menu.items.length > 0)
  const hasFooterMenu = menus.some((menu) => menu.placement === "footer" && menu.items.length > 0)
  const hasValidBrandColors =
    /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(settings.primaryColor) &&
    /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(settings.accentColor) &&
    /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(settings.backgroundColor)

  const tasks: SetupTask[] = [
    {
      id: "shop-details",
      label: "Shop name and description",
      completed:
        settings.name.trim().length > 0 &&
        settings.description.trim().length > 0 &&
        hasValidBrandColors,
    },
    {
      id: "shop-settings",
      label: "Core shop settings",
      completed: settings.paymentMethods.length > 0 && settings.deliveryCountries.length > 0,
    },
    {
      id: "starter-homepages",
      label: "Starter homepage templates",
      completed: seededPages.length >= 3,
    },
    {
      id: "active-homepage",
      label: "Active homepage selected",
      completed: Boolean(activeHomePage),
    },
    {
      id: "store-menus",
      label: "Header and footer menus",
      completed: hasHeaderMenu && hasFooterMenu,
    },
  ]

  return {
    wizardCompleted: Boolean(row?.completed_at),
    completedAt: row?.completed_at ?? null,
    completedBy: row?.completed_by ?? null,
    tasks,
  }
}

export async function getSetupWizardData() {
  const [pages, status, settings, menus, shippingRules] = await Promise.all([
    ensureSeededHomePages(),
    getShopSetupStatus(),
    getCompanySettings({ fresh: true }),
    ensureSeededDefaultMenus(),
    getAdminShippingRules({ fresh: true }),
  ])
  const setupMenus = toSetupMenus(menus)

  return {
    status,
    shippingRules,
    settings,
    homePages: pages.filter((page) => page.slug.toLowerCase().includes("home")),
    headerMenuItems: setupMenus.headerMenuItems,
    footerSections: setupMenus.footerSections,
  }
}

export async function completeSetupWizard(input: {
  shippingRates: SetupRate[]
  adminUserId: string
  settings: CompanySettingsInput
  homePageId: string
  headerMenuItems: Array<{ id?: string; label: string; href: string }>
  footerSections: Array<{
    id?: string
    label: string
    href?: string
    links: Array<{ id?: string; label: string; href: string }>
  }>
}) {
  await saveSetupShipping(input.settings.deliveryCountries, input.shippingRates)
  await saveCompanySettings(input.settings)
  await ensureSeededHomePages()
  await ensureSeededDefaultMenus()
  await setActiveHomePage(input.homePageId)
  await saveSetupMenus({
    headerMenuItems: input.headerMenuItems,
    footerSections: input.footerSections,
  })
  await query(
    `INSERT INTO shop_setup (id, completed_at, completed_by, updated_at)
     VALUES ($1, NOW(), $2, NOW())
     ON CONFLICT (id)
     DO UPDATE SET completed_at = EXCLUDED.completed_at,
                   completed_by = EXCLUDED.completed_by,
                   updated_at = NOW()`,
    [SHOP_SETUP_ROW_ID, input.adminUserId]
  )

  return getShopSetupStatus()
}
