"use client"

import { useMemo, useState } from "react"
import { AdminMenusTab } from "@/components/admin/tabs/menus-tab"
import type { Collection } from "@/lib/types"

type AdminCustomPage = {
  id: string
  slug: string
  title: string
}

type AdminMenuItem = {
  id: string
  label: string
  linkType: "custom" | "page" | "collection"
  href: string
  pageSlug: string | null
  collectionSlug: string | null
  parentId: string | null
  sortOrder: number
  isActive: boolean
}

type AdminMenu = {
  id: string
  name: string
  placement: "header" | "footer" | "spotlight" | "unassigned"
  items: AdminMenuItem[]
}

type SaveMenusResponse = {
  ok: true
  menus: AdminMenu[]
  menuIdMap?: Record<string, string>
  itemIdMap?: Record<string, string>
}

function createEmptyMenu(): AdminMenu {
  return {
    id: `tmp-menu-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    name: "New menu",
    placement: "unassigned",
    items: [],
  }
}

function createEmptyMenuItem(parentId: string | null = null): AdminMenuItem {
  return {
    id: `tmp-item-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    label: "",
    linkType: "custom",
    href: "",
    pageSlug: null,
    collectionSlug: null,
    parentId,
    sortOrder: 0,
    isActive: true,
  }
}

function normalizeMenuItem(item: AdminMenuItem, sortOrder: number): AdminMenuItem {
  return {
    ...item,
    label: item.label.trim(),
    href: item.href.trim(),
    sortOrder,
  }
}

export function AdminMenusScreen({
  initialMenus,
  pages,
  collections,
}: {
  initialMenus: AdminMenu[]
  pages: AdminCustomPage[]
  collections: Collection[]
}) {
  const [menus, setMenus] = useState(initialMenus)
  const [selectedMenuId, setSelectedMenuId] = useState<string | null>(null)
  const [selectedMenuItemId, setSelectedMenuItemId] = useState<string | null>(null)
  const [menuSaving, setMenuSaving] = useState(false)
  const [menuMessage, setMenuMessage] = useState("")

  const selectedMenu = useMemo(
    () => menus.find((menu) => menu.id === selectedMenuId) ?? null,
    [menus, selectedMenuId]
  )

  const selectedMenuItem = useMemo(
    () => selectedMenu?.items.find((item) => item.id === selectedMenuItemId) ?? null,
    [selectedMenu, selectedMenuItemId]
  )


  function updateSelectedMenu(patch: Partial<Omit<AdminMenu, "id" | "items">>) {
    if (!selectedMenuId) return
    setMenus((prev) => prev.map((menu) => (menu.id === selectedMenuId ? { ...menu, ...patch } : menu)))
  }

  function setSelectedMenuItems(updater: (items: AdminMenuItem[]) => AdminMenuItem[]) {
    if (!selectedMenuId) return
    setMenus((prev) =>
      prev.map((menu) => {
        if (menu.id !== selectedMenuId) return menu
        return { ...menu, items: updater(menu.items) }
      })
    )
  }

  function createMenu() {
    const next = createEmptyMenu()
    setMenus((prev) => [...prev, next])
    setSelectedMenuId(next.id)
    setSelectedMenuItemId(null)
    setMenuMessage("")
  }

  function deleteSelectedMenu() {
    if (!selectedMenuId) return
    setMenus((prev) => prev.filter((menu) => menu.id !== selectedMenuId))
    setSelectedMenuItemId(null)
    setMenuMessage("")
  }

  function addMenuItem(parentId: string | null = null) {
    const rootCount = selectedMenu?.items.filter((item) => item.parentId === null).length ?? 0
    const siblingCount = selectedMenu?.items.filter((item) => item.parentId === parentId).length ?? 0
    const item = createEmptyMenuItem(parentId)
    item.sortOrder = parentId ? siblingCount : rootCount

    setSelectedMenuItems((items) => [...items, item])
    setSelectedMenuItemId(item.id)
    setMenuMessage("")
  }

  function updateMenuItem(id: string, patch: Partial<AdminMenuItem>) {
    setSelectedMenuItems((items) =>
      items.map((item) => {
        if (item.id !== id) return item

        const next = { ...item, ...patch }
        if (patch.linkType && patch.linkType !== item.linkType) {
          next.href = ""
          next.pageSlug = null
          next.collectionSlug = null
        }
        return next
      })
    )
  }

  function removeMenuItem(id: string) {
    setSelectedMenuItems((items) => {
      const idsToRemove = new Set<string>([id])
      let changed = true

      while (changed) {
        changed = false
        for (const item of items) {
          if (item.parentId && idsToRemove.has(item.parentId) && !idsToRemove.has(item.id)) {
            idsToRemove.add(item.id)
            changed = true
          }
        }
      }

      return items.filter((item) => !idsToRemove.has(item.id))
    })
    if (selectedMenuItemId === id) setSelectedMenuItemId(null)
    setMenuMessage("")
  }

  function moveMenuItem(id: string, direction: "up" | "down") {
    setSelectedMenuItems((items) => {
      const currentItem = items.find((item) => item.id === id)
      if (!currentItem) return items

      const siblings = items
        .filter((item) => item.parentId === currentItem.parentId)
        .sort((a, b) => a.sortOrder - b.sortOrder)

      const currentIndex = siblings.findIndex((item) => item.id === id)
      if (currentIndex === -1) return items

      const targetIndex = direction === "up" ? currentIndex - 1 : currentIndex + 1
      if (targetIndex < 0 || targetIndex >= siblings.length) return items

      const reordered = [...siblings]
      const [movedItem] = reordered.splice(currentIndex, 1)
      reordered.splice(targetIndex, 0, movedItem)

      const orderMap = new Map(reordered.map((item, index) => [item.id, index]))
      return items.map((item) =>
        item.parentId === currentItem.parentId
          ? { ...item, sortOrder: orderMap.get(item.id) ?? item.sortOrder }
          : item
      )
    })
    setMenuMessage("")
  }

  function moveMenuItemTo(id: string, parentId: string | null, index: number) {
    setSelectedMenuItems((items) => {
      const moved = items.find((item) => item.id === id)
      if (!moved || id === parentId) return items

      const hasChildren = items.some((item) => item.parentId === id)
      if (parentId && hasChildren) return items

      const siblings = items
        .filter((item) => item.parentId === parentId && item.id !== id)
        .sort((a, b) => a.sortOrder - b.sortOrder)
      const insertAt = Math.max(0, Math.min(index, siblings.length))
      siblings.splice(insertAt, 0, { ...moved, parentId })
      const order = new Map(siblings.map((item, itemIndex) => [item.id, itemIndex]))

      return items.map((item) =>
        order.has(item.id)
          ? { ...item, parentId, sortOrder: order.get(item.id)! }
          : item
      )
    })
    setMenuMessage("")
  }

  async function saveMenus() {
    setMenuSaving(true)
    setMenuMessage("")
    const currentSelectedMenuId = selectedMenuId
    const currentSelectedMenuItemId = selectedMenuItemId

    const response = await fetch("/api/admin/menus", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        menus: menus.map((menu) => {
          const rootItems = menu.items.filter((item) => item.parentId === null).sort((a, b) => a.sortOrder - b.sortOrder)
          const orderedItems: AdminMenuItem[] = []

          rootItems.forEach((root, rootIndex) => {
            orderedItems.push(normalizeMenuItem(root, rootIndex))
            const children = menu.items
              .filter((item) => item.parentId === root.id)
              .sort((a, b) => a.sortOrder - b.sortOrder)
              .map((child, childIndex) => normalizeMenuItem(child, childIndex))
            orderedItems.push(...children)
          })

          return {
            id: menu.id,
            name: menu.name.trim(),
            placement: menu.placement,
            items: orderedItems,
          }
        }),
      }),
    }).catch(() => null)

    setMenuSaving(false)
    if (!response?.ok) {
      const data = (await response?.json?.().catch(() => null)) as { error?: string } | null
      setMenuMessage(data?.error ?? "Failed to save menus.")
      return
    }

    const data = (await response.json().catch(() => null)) as SaveMenusResponse | null
    if (Array.isArray(data?.menus)) {
      setMenus(data.menus)

      const resolvedMenuId =
        (currentSelectedMenuId && data.menuIdMap?.[currentSelectedMenuId]) ||
        currentSelectedMenuId
      const nextSelectedMenu = resolvedMenuId
        ? data.menus.find((menu) => menu.id === resolvedMenuId) ?? null
        : null

      setSelectedMenuId(nextSelectedMenu?.id ?? data.menus[0]?.id ?? null)

      const resolvedItemId =
        (currentSelectedMenuItemId && data.itemIdMap?.[currentSelectedMenuItemId]) ||
        currentSelectedMenuItemId
      const nextSelectedItem =
        resolvedItemId && nextSelectedMenu
          ? nextSelectedMenu.items.find((item) => item.id === resolvedItemId) ?? null
          : null

      setSelectedMenuItemId(nextSelectedItem?.id ?? null)
    }

    setMenuMessage("Menus saved.")
  }

  const placementCounts = useMemo(
    () => ({
      header: menus.filter((menu) => menu.placement === "header").length,
      footer: menus.filter((menu) => menu.placement === "footer").length,
      spotlight: menus.filter((menu) => menu.placement === "spotlight").length,
    }),
    [menus]
  )

  return (
    <AdminMenusTab
      menus={menus}
      selectedMenuId={selectedMenuId}
      setSelectedMenuId={(id) => {
        setSelectedMenuId(id)
        setSelectedMenuItemId(null)
      }}
      selectedMenu={selectedMenu}
      selectedMenuItemId={selectedMenuItemId}
      setSelectedMenuItemId={setSelectedMenuItemId}
      selectedMenuItem={selectedMenuItem}
      createMenu={createMenu}
      deleteSelectedMenu={deleteSelectedMenu}
      updateSelectedMenu={updateSelectedMenu}
      addMenuItem={addMenuItem}
      updateMenuItem={updateMenuItem}
      removeMenuItem={removeMenuItem}
      moveMenuItem={moveMenuItem}
      moveMenuItemTo={moveMenuItemTo}
      pages={pages}
      collections={collections}
      menuSaving={menuSaving}
      menuMessage={menuMessage}
      saveMenus={() => void saveMenus()}
      placementCounts={placementCounts}
    />
  )
}
