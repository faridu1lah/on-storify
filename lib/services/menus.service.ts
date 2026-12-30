import "server-only"

import { unstable_cache } from "next/cache"
import { randomUUID } from "node:crypto"
import { query } from "@/lib/db"

export type MenuLinkType = "custom" | "page" | "collection"
export type MenuPlacement = "header" | "footer" | "spotlight" | "unassigned"

type MenuRow = {
  id: string
  name: string
  placement: MenuPlacement
}

type MenuItemRow = {
  id: string
  menu_id: string
  label: string
  link_type: MenuLinkType
  href: string
  page_slug: string | null
  collection_slug: string | null
  parent_id: string | null
  sort_order: number
  is_active: boolean
}

type LegacyNavigationItemRow = {
  id: string
  label: string
  link_type: MenuLinkType
  href: string
  page_slug: string | null
  collection_slug: string | null
  parent_id: string | null
  menu_location: "header" | "footer"
  sort_order: number
  is_active: boolean
}

export type AdminMenuItem = {
  id: string
  label: string
  linkType: MenuLinkType
  href: string
  pageSlug: string | null
  collectionSlug: string | null
  parentId: string | null
  sortOrder: number
  isActive: boolean
}

export type AdminMenu = {
  id: string
  name: string
  placement: MenuPlacement
  items: AdminMenuItem[]
}

export type SaveMenuItemInput = {
  id?: string
  label: string
  linkType: MenuLinkType
  href?: string
  pageSlug?: string | null
  collectionSlug?: string | null
  parentId?: string | null
  sortOrder: number
  isActive: boolean
}

export type SaveMenuInput = {
  id?: string
  name: string
  placement: MenuPlacement
  items: SaveMenuItemInput[]
}

export type SaveMenusResult = {
  menus: AdminMenu[]
  menuIdMap: Record<string, string>
  itemIdMap: Record<string, string>
}

export type PublicMenuItem = {
  id: string
  label: string
  href: string
  children: PublicMenuItem[]
}

export type PublicFooterSection = {
  id: string
  label: string
  href: string | null
  children: PublicMenuItem[]
}

const uuidLike = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
function resolveInputHref(item: Pick<SaveMenuItemInput, "linkType" | "href" | "pageSlug" | "collectionSlug">) {
  if (item.linkType === "page") return item.pageSlug?.trim() ? `/${item.pageSlug.trim()}` : ""
  if (item.linkType === "collection") return item.collectionSlug?.trim() ? `/collections/${item.collectionSlug.trim()}` : ""
  return item.href?.trim() || ""
}

function toPublicHref(row: Pick<MenuItemRow, "link_type" | "href" | "page_slug" | "collection_slug">) {
  if (row.link_type === "page" && row.page_slug) return `/${row.page_slug}`
  if (row.link_type === "collection" && row.collection_slug) return `/collections/${row.collection_slug}`
  return row.href?.trim() || "#"
}

export function fallbackHeaderMenu(): PublicMenuItem[] {
  return [
    { id: "shop", label: "Shop", href: "/shop", children: [] },
    { id: "women", label: "Women", href: "/collections/women", children: [] },
    { id: "men", label: "Men", href: "/collections/men", children: [] },
    { id: "wedding", label: "Wedding", href: "/collections/wedding", children: [] },
  ]
}

export function fallbackFooterMenu(): PublicFooterSection[] {
  return [
    {
      id: "shop",
      label: "Shop",
      href: null,
      children: [
        { id: "women", label: "Women's Collection", href: "/collections/women", children: [] },
        { id: "men", label: "Men's Collection", href: "/collections/men", children: [] },
        { id: "wedding", label: "Wedding Pieces", href: "/collections/wedding", children: [] },
        { id: "all-products", label: "All Products", href: "/shop", children: [] },
      ],
    },
    {
      id: "company",
      label: "Company",
      href: null,
      children: [
        { id: "about", label: "About Us", href: "/about", children: [] },
        { id: "craft", label: "Our Craft", href: "/about", children: [] },
        { id: "press", label: "Press", href: "#", children: [] },
        { id: "careers", label: "Careers", href: "#", children: [] },
      ],
    },
    {
      id: "support",
      label: "Support",
      href: null,
      children: [
        { id: "contact", label: "Contact Us", href: "/contact", children: [] },
        { id: "shipping-info", label: "Shipping Info", href: "/shipping-info", children: [] },
        { id: "returns", label: "Returns & Exchanges", href: "/returns-exchanges", children: [] },
        { id: "size-guide", label: "Size Guide", href: "/size-guide", children: [] },
      ],
    },
  ]
}

function buildDefaultHeaderMenuInput(): SaveMenuInput {
  return {
    name: "Header navigation",
    placement: "header",
    items: [
      {
        label: "Shop",
        linkType: "page",
        pageSlug: "shop",
        sortOrder: 0,
        isActive: true,
      },
      {
        label: "Women's Collection",
        linkType: "collection",
        collectionSlug: "women",
        sortOrder: 1,
        isActive: true,
      },
      {
        label: "Men's Collection",
        linkType: "collection",
        collectionSlug: "men",
        sortOrder: 2,
        isActive: true,
      },
      {
        label: "Wedding Pieces",
        linkType: "collection",
        collectionSlug: "wedding",
        sortOrder: 3,
        isActive: true,
      },
      {
        label: "Contact",
        linkType: "page",
        pageSlug: "contact",
        sortOrder: 4,
        isActive: true,
      },
    ],
  }
}

function buildDefaultFooterMenuInput(): SaveMenuInput {
  const shopId = randomUUID()
  const companyId = randomUUID()
  const supportId = randomUUID()
  const socialsId = randomUUID()

  return {
    name: "Footer navigation",
    placement: "footer",
    items: [
      {
        id: shopId,
        label: "Shop",
        linkType: "custom",
        href: "",
        sortOrder: 0,
        isActive: true,
      },
      {
        label: "Women's Collection",
        linkType: "collection",
        collectionSlug: "women",
        parentId: shopId,
        sortOrder: 0,
        isActive: true,
      },
      {
        label: "Men's Collection",
        linkType: "collection",
        collectionSlug: "men",
        parentId: shopId,
        sortOrder: 1,
        isActive: true,
      },
      {
        label: "Wedding Pieces",
        linkType: "collection",
        collectionSlug: "wedding",
        parentId: shopId,
        sortOrder: 2,
        isActive: true,
      },
      {
        label: "All Products",
        linkType: "page",
        pageSlug: "shop",
        parentId: shopId,
        sortOrder: 3,
        isActive: true,
      },
      {
        id: companyId,
        label: "Company",
        linkType: "custom",
        href: "",
        sortOrder: 1,
        isActive: true,
      },
      {
        label: "About Us",
        linkType: "page",
        pageSlug: "about",
        parentId: companyId,
        sortOrder: 0,
        isActive: true,
      },
      {
        label: "Privacy Policy",
        linkType: "page",
        pageSlug: "privacy-policy",
        parentId: companyId,
        sortOrder: 1,
        isActive: true,
      },
      {
        label: "Terms of Service",
        linkType: "page",
        pageSlug: "terms-of-service",
        parentId: companyId,
        sortOrder: 2,
        isActive: true,
      },
      {
        id: supportId,
        label: "Support",
        linkType: "custom",
        href: "",
        sortOrder: 2,
        isActive: true,
      },
      {
        label: "Contact Us",
        linkType: "page",
        pageSlug: "contact",
        parentId: supportId,
        sortOrder: 0,
        isActive: true,
      },
      {
        label: "Shipping Info",
        linkType: "page",
        pageSlug: "shipping-info",
        parentId: supportId,
        sortOrder: 1,
        isActive: true,
      },
      {
        label: "Returns & Exchanges",
        linkType: "page",
        pageSlug: "returns-exchanges",
        parentId: supportId,
        sortOrder: 2,
        isActive: true,
      },
      {
        label: "Size Guide",
        linkType: "page",
        pageSlug: "size-guide",
        parentId: supportId,
        sortOrder: 3,
        isActive: true,
      },
      {
        id: socialsId,
        label: "Socials",
        linkType: "custom",
        href: "",
        sortOrder: 3,
        isActive: true,
      },
      {
        label: "Instagram",
        linkType: "custom",
        href: "https://instagram.com",
        parentId: socialsId,
        sortOrder: 0,
        isActive: true,
      },
      {
        label: "TikTok",
        linkType: "custom",
        href: "https://tiktok.com",
        parentId: socialsId,
        sortOrder: 1,
        isActive: true,
      },
      {
        label: "Facebook",
        linkType: "custom",
        href: "https://facebook.com",
        parentId: socialsId,
        sortOrder: 2,
        isActive: true,
      },
    ],
  }
}

async function navigationItemsTableExists() {
  const result = await query<{ exists: boolean }>(
    `SELECT EXISTS (
       SELECT 1
       FROM information_schema.tables
       WHERE table_schema = 'public' AND table_name = 'navigation_items'
     ) AS exists`
  )

  return result.rows[0]?.exists ?? false
}

async function migrateLegacyNavigationItemsIfNeeded() {
  const existingMenus = await query<{ count: string }>(`SELECT COUNT(*)::text AS count FROM menus`)
  if (Number(existingMenus.rows[0]?.count ?? 0) > 0) return

  const hasLegacyTable = await navigationItemsTableExists()
  if (!hasLegacyTable) return

  const legacyItemsResult = await query<LegacyNavigationItemRow>(
    `SELECT id, label, link_type, href, page_slug, collection_slug, parent_id, menu_location, sort_order, is_active
     FROM navigation_items
     ORDER BY sort_order ASC, created_at ASC`
  )
  if (legacyItemsResult.rows.length === 0) return

  const grouped = new Map<"header" | "footer", LegacyNavigationItemRow[]>()
  for (const row of legacyItemsResult.rows) {
    const current = grouped.get(row.menu_location) ?? []
    current.push(row)
    grouped.set(row.menu_location, current)
  }

  for (const [placement, rows] of grouped.entries()) {
    const menuId = randomUUID()
    await query(`INSERT INTO menus (id, name, placement) VALUES ($1, $2, $3)`, [
      menuId,
      placement === "header" ? "Header navigation" : "Footer navigation",
      placement,
    ])

    const allowedIds = new Set(rows.map((row) => row.id))
    for (const row of rows) {
      await query(
        `INSERT INTO menu_items (id, menu_id, label, link_type, href, page_slug, collection_slug, parent_id, sort_order, is_active)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [
          row.id,
          menuId,
          row.label,
          row.link_type,
          row.href ?? "",
          row.page_slug,
          row.collection_slug,
          row.parent_id && allowedIds.has(row.parent_id) ? row.parent_id : null,
          row.sort_order,
          row.is_active,
        ]
      )
    }
  }
}

function normalizeAdminItem(row: MenuItemRow): AdminMenuItem {
  return {
    id: row.id,
    label: row.label,
    linkType: row.link_type,
    href: row.href,
    pageSlug: row.page_slug,
    collectionSlug: row.collection_slug,
    parentId: row.parent_id,
    sortOrder: row.sort_order,
    isActive: row.is_active,
  }
}

function buildChildrenMap(items: Array<{ id: string; parentId: string | null }>) {
  const map = new Map<string | null, string[]>()
  for (const item of items) {
    const current = map.get(item.parentId) ?? []
    current.push(item.id)
    map.set(item.parentId, current)
  }
  return map
}

function validateMenus(menus: SaveMenuInput[]) {
  const headerCount = menus.filter((menu) => menu.placement === "header").length
  const footerCount = menus.filter((menu) => menu.placement === "footer").length
  const spotlightCount = menus.filter((menu) => menu.placement === "spotlight").length
  if (headerCount > 1) throw new Error("Only one menu can be assigned to the header.")
  if (footerCount > 1) throw new Error("Only one menu can be assigned to the footer.")
  if (spotlightCount > 1) throw new Error("Only one menu can be assigned to Spotlight.")

  for (const menu of menus) {
    if (!menu.name.trim()) throw new Error("Menu name is required.")

    const itemIds = new Set(menu.items.map((item) => item.id).filter((value): value is string => Boolean(value)))
    const childrenMap = buildChildrenMap(menu.items.map((item) => ({ id: item.id || randomUUID(), parentId: item.parentId ?? null })))

    for (const item of menu.items) {
      if (!item.label.trim()) throw new Error("Every menu item needs a label.")
      if (item.parentId && item.parentId === item.id) throw new Error("A menu item cannot be its own parent.")
      if (item.parentId && !itemIds.has(item.parentId)) throw new Error("A menu item has an invalid parent.")
    }

    const resolvedIds = new Map<string, string>()
    for (const item of menu.items) {
      const resolvedId = item.id && uuidLike.test(item.id) ? item.id : randomUUID()
      if (item.id) resolvedIds.set(item.id, resolvedId)
      resolvedIds.set(resolvedId, resolvedId)
    }

    const normalizedItems = menu.items.map((item) => ({
      ...item,
      id: item.id ? resolvedIds.get(item.id) ?? randomUUID() : randomUUID(),
      parentId: item.parentId ? resolvedIds.get(item.parentId) ?? null : null,
    }))

    const normalizedChildrenMap = buildChildrenMap(normalizedItems.map((item) => ({ id: item.id, parentId: item.parentId })))
    const visiting = new Set<string>()
    const visited = new Set<string>()

    function walk(id: string, depth: number) {
      if (depth > 1) throw new Error("Menu items can only have one level of children.")
      if (visiting.has(id)) throw new Error("Menu items cannot contain circular parent relationships.")
      if (visited.has(id)) return
      visiting.add(id)
      for (const childId of normalizedChildrenMap.get(id) ?? []) {
        walk(childId, depth + 1)
      }
      visiting.delete(id)
      visited.add(id)
    }

    for (const rootId of normalizedChildrenMap.get(null) ?? []) {
      walk(rootId, 0)
    }

    for (const item of normalizedItems) {
      const href = resolveInputHref(item)
      const hasChildren = (normalizedChildrenMap.get(item.id) ?? []).length > 0
      const isChild = item.parentId !== null

      if (isChild && !href) throw new Error(`Child menu item "${item.label}" needs a destination.`)
      if (!isChild && !href && !hasChildren) {
        throw new Error(`Top-level menu item "${item.label}" needs a destination or children.`)
      }
    }
  }
}

async function getAdminMenusUncached(): Promise<AdminMenu[]> {
  await migrateLegacyNavigationItemsIfNeeded()

  const [menusResult, itemsResult] = await Promise.all([
    query<MenuRow>(`SELECT id, name, placement FROM menus ORDER BY created_at ASC`),
    query<MenuItemRow>(
      `SELECT id, menu_id, label, link_type, href, page_slug, collection_slug, parent_id, sort_order, is_active
       FROM menu_items
       ORDER BY sort_order ASC, created_at ASC`
    ),
  ])

  const itemsByMenu = new Map<string, AdminMenuItem[]>()
  for (const row of itemsResult.rows) {
    const current = itemsByMenu.get(row.menu_id) ?? []
    current.push(normalizeAdminItem(row))
    itemsByMenu.set(row.menu_id, current)
  }

  const menus = menusResult.rows.map((menu) => ({
    id: menu.id,
    name: menu.name,
    placement: menu.placement,
    items: itemsByMenu.get(menu.id) ?? [],
  }))

  return menus
}

export async function getAdminMenus(): Promise<AdminMenu[]> {
  return getAdminMenusUncached()
}

export async function ensureSeededDefaultMenus(): Promise<AdminMenu[]> {
  const existingMenus = await getAdminMenusUncached()
  const headerMenu = existingMenus.find((menu) => menu.placement === "header")
  const footerMenu = existingMenus.find((menu) => menu.placement === "footer")

  if (headerMenu?.items.length && footerMenu?.items.length) {
    return existingMenus
  }

  const menusWithoutAssignedGaps: SaveMenuInput[] = existingMenus
    .filter((menu) => {
    if (menu.placement === "header") return headerMenu?.items.length
    if (menu.placement === "footer") return footerMenu?.items.length
    return true
    })
    .map((menu) => ({
      id: menu.id,
      name: menu.name,
      placement: menu.placement,
      items: menu.items.map((item) => ({
        id: item.id,
        label: item.label,
        linkType: item.linkType,
        href: item.href,
        pageSlug: item.pageSlug,
        collectionSlug: item.collectionSlug,
        parentId: item.parentId,
        sortOrder: item.sortOrder,
        isActive: item.isActive,
      })),
    }))

  const nextMenus: SaveMenuInput[] = [...menusWithoutAssignedGaps]

  if (!headerMenu?.items.length) {
    nextMenus.push(buildDefaultHeaderMenuInput())
  }

  if (!footerMenu?.items.length) {
    nextMenus.push(buildDefaultFooterMenuInput())
  }

  return (await saveMenus(nextMenus)).menus
}

export async function saveMenus(menus: SaveMenuInput[]): Promise<SaveMenusResult> {
  await migrateLegacyNavigationItemsIfNeeded()
  validateMenus(menus)

  const menuIdMap = new Map<string, string>()
  const globalItemIdMap = new Map<string, string>()
  for (const menu of menus) {
    const resolvedId = menu.id && uuidLike.test(menu.id) ? menu.id : randomUUID()
    if (menu.id) menuIdMap.set(menu.id, resolvedId)
    menuIdMap.set(resolvedId, resolvedId)
  }

  const persistedMenus: AdminMenu[] = []

  await query(`DELETE FROM menus`)

  for (const menu of menus) {
    const menuId = menu.id ? menuIdMap.get(menu.id) ?? randomUUID() : randomUUID()
    await query(`INSERT INTO menus (id, name, placement) VALUES ($1, $2, $3)`, [menuId, menu.name.trim(), menu.placement])

    const itemIdMap = new Map<string, string>()
    for (const item of menu.items) {
      const resolvedId = item.id && uuidLike.test(item.id) ? item.id : randomUUID()
      if (item.id) itemIdMap.set(item.id, resolvedId)
      itemIdMap.set(resolvedId, resolvedId)
      if (item.id) globalItemIdMap.set(item.id, resolvedId)
      globalItemIdMap.set(resolvedId, resolvedId)
    }

    const persistedItems: AdminMenuItem[] = []

    for (const item of menu.items) {
      const itemId = item.id ? itemIdMap.get(item.id) ?? randomUUID() : randomUUID()
      const parentId = item.parentId ? itemIdMap.get(item.parentId) ?? null : null
      await query(
        `INSERT INTO menu_items (id, menu_id, label, link_type, href, page_slug, collection_slug, parent_id, sort_order, is_active)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [
          itemId,
          menuId,
          item.label.trim(),
          item.linkType,
          item.href?.trim() || "",
          item.pageSlug?.trim() || null,
          item.collectionSlug?.trim() || null,
          parentId,
          item.sortOrder,
          item.isActive,
        ]
      )

      persistedItems.push({
        id: itemId,
        label: item.label.trim(),
        linkType: item.linkType,
        href: item.href?.trim() || "",
        pageSlug: item.pageSlug?.trim() || null,
        collectionSlug: item.collectionSlug?.trim() || null,
        parentId,
        sortOrder: item.sortOrder,
        isActive: item.isActive,
      })
    }

    persistedMenus.push({
      id: menuId,
      name: menu.name.trim(),
      placement: menu.placement,
      items: persistedItems,
    })
  }

  return {
    menus: persistedMenus,
    menuIdMap: Object.fromEntries(menuIdMap.entries()),
    itemIdMap: Object.fromEntries(globalItemIdMap.entries()),
  }
}

async function getAssignedMenuRows(placement: "header" | "footer" | "spotlight") {
  await migrateLegacyNavigationItemsIfNeeded()

  const menuResult = await query<MenuRow>(
    `SELECT id, name, placement
     FROM menus
     WHERE placement = $1
     ORDER BY updated_at DESC, created_at DESC
     LIMIT 1`,
    [placement]
  )

  const menu = menuResult.rows[0]
  if (!menu) return null

  const itemsResult = await query<MenuItemRow>(
    `SELECT id, menu_id, label, link_type, href, page_slug, collection_slug, parent_id, sort_order, is_active
     FROM menu_items
     WHERE menu_id = $1 AND is_active = true
     ORDER BY sort_order ASC, created_at ASC`,
    [menu.id]
  )

  return { menu, items: itemsResult.rows }
}

async function getHeaderMenuItemsUncached(): Promise<PublicMenuItem[]> {
  const assigned = await getAssignedMenuRows("header")
  if (!assigned || assigned.items.length === 0) return []

  const byParent = new Map<string | null, MenuItemRow[]>()
  for (const row of assigned.items) {
    const current = byParent.get(row.parent_id) ?? []
    current.push(row)
    byParent.set(row.parent_id, current)
  }

  function build(parentId: string | null): PublicMenuItem[] {
    return (byParent.get(parentId) ?? []).map((row) => ({
      id: row.id,
      label: row.label,
      href: toPublicHref(row),
      children: build(row.id),
    }))
  }

  return build(null)
}

const getHeaderMenuItemsCached = unstable_cache(getHeaderMenuItemsUncached, ["header-menu"], { revalidate: 3600, tags: ["site-menus"] })
export async function getHeaderMenuItems(): Promise<PublicMenuItem[]> { return getHeaderMenuItemsCached() }

async function getFooterMenuSectionsUncached(): Promise<PublicFooterSection[]> {
  const assigned = await getAssignedMenuRows("footer")
  if (!assigned || assigned.items.length === 0) return []

  const byParent = new Map<string | null, MenuItemRow[]>()
  for (const row of assigned.items) {
    const current = byParent.get(row.parent_id) ?? []
    current.push(row)
    byParent.set(row.parent_id, current)
  }

  const sections = (byParent.get(null) ?? []).map((row) => ({
    id: row.id,
    label: row.label,
    href: (() => {
      const href = toPublicHref(row)
      return href === "#" ? null : href
    })(),
    children: (byParent.get(row.id) ?? []).map((child) => ({
      id: child.id,
      label: child.label,
      href: toPublicHref(child),
      children: [],
    })),
  }))

  return sections
}

const getFooterMenuSectionsCached = unstable_cache(getFooterMenuSectionsUncached, ["footer-menu"], { revalidate: 3600, tags: ["site-menus"] })
export async function getFooterMenuSections(): Promise<PublicFooterSection[]> { return getFooterMenuSectionsCached() }

async function getSpotlightMenuItemsUncached(): Promise<PublicMenuItem[]> {
  const assigned = await getAssignedMenuRows("spotlight")
  if (!assigned || assigned.items.length === 0) return []

  const items = assigned.items
    .filter((row) => row.parent_id === null)
    .map((row) => ({
      id: row.id,
      label: row.label,
      href: toPublicHref(row),
      children: [],
    }))

  return items
}

const getSpotlightMenuItemsCached = unstable_cache(getSpotlightMenuItemsUncached, ["spotlight-menu"], { revalidate: 3600, tags: ["site-menus"] })
export async function getSpotlightMenuItems(): Promise<PublicMenuItem[]> { return getSpotlightMenuItemsCached() }
