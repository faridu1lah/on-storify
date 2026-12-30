"use client"

import { Fragment, useEffect, useState } from "react"
import { DndContext, DragOverlay, PointerSensor, useDroppable, useSensor, useSensors, type DragEndEvent, type DragOverEvent } from "@dnd-kit/core"
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { ArrowLeft, FolderTree, GripVertical, Pencil, Plus, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { Collection } from "@/lib/types"
import { useTranslations } from "next-intl"

type AdminCustomPage = { id: string; slug: string; title: string }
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
type Props = {
  menus: AdminMenu[]
  selectedMenuId: string | null
  setSelectedMenuId: (id: string | null) => void
  selectedMenu: AdminMenu | null
  selectedMenuItemId: string | null
  setSelectedMenuItemId: (id: string | null) => void
  selectedMenuItem: AdminMenuItem | null
  createMenu: () => void
  deleteSelectedMenu: () => void
  updateSelectedMenu: (patch: Partial<Omit<AdminMenu, "id" | "items">>) => void
  addMenuItem: (parentId?: string | null) => void
  updateMenuItem: (id: string, patch: Partial<AdminMenuItem>) => void
  removeMenuItem: (id: string) => void
  moveMenuItem: (id: string, direction: "up" | "down") => void
  moveMenuItemTo: (id: string, parentId: string | null, index: number) => void
  pages: AdminCustomPage[]
  collections: Collection[]
  menuSaving: boolean
  menuMessage: string
  saveMenus: () => void
  placementCounts: { header: number; footer: number; spotlight: number }
}

export function AdminMenusTab(props: Props) {
  const ta = useTranslations("admin")
  const placementLabel = (value: AdminMenu["placement"]) => ({ unassigned: ta("notConnected"), header: ta("headerLabel"), footer: ta("footerLabel"), spotlight: ta("spotlight") })[value]
  const destination = (item: AdminMenuItem) => item.linkType === "page"
    ? (item.pageSlug ? `/${item.pageSlug}` : ta("noPageSelected"))
    : item.linkType === "collection"
      ? (item.collectionSlug ? `/collections/${item.collectionSlug}` : ta("noCollectionSelected"))
      : item.href || ta("noCustomLink")
  const {
    menus, selectedMenu, selectedMenuItemId, setSelectedMenuId, setSelectedMenuItemId,
    selectedMenuItem, createMenu, deleteSelectedMenu, updateSelectedMenu, addMenuItem,
    updateMenuItem, removeMenuItem, moveMenuItemTo, pages, collections, menuSaving,
    menuMessage, saveMenus, placementCounts,
  } = props
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }))
  const [draggedItemId, setDraggedItemId] = useState<string | null>(null)
  const [nestingTargetId, setNestingTargetId] = useState<string | null>(null)
  useEffect(() => { const handler = () => createMenu(); window.addEventListener("admin:create", handler); return () => window.removeEventListener("admin:create", handler) }, [createMenu])

  if (!selectedMenu) {
    return (
      <div className="-m-4 min-h-[calc(100vh-4rem)] bg-card p-3 sm:-m-6 sm:p-4 lg:-m-8 lg:p-5">
        <div className="space-y-1.5">
          {menus.length === 0 ? <p className="px-2 py-3 text-xs text-muted-foreground">{ta("noMenusCreatedYet")}</p> : null}
          {menus.map((menu) => (
            <div
              key={menu.id}
              className="flex cursor-pointer items-center justify-between rounded-lg border border-border px-2.5 py-2"
              onDoubleClick={() => setSelectedMenuId(menu.id)}
            >
              <div>
                <div className="flex items-center gap-2">
                  <p className="font-medium">{menu.name}</p>
                  <span className="rounded bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">{placementLabel(menu.placement)}</span>
                </div>
                <p className="text-xs text-muted-foreground">{menu.items.length} items · Double-click to open</p>
              </div>
              <Button size="sm" variant="outline" onClick={() => setSelectedMenuId(menu.id)}><Pencil className="mr-1 h-3.5 w-3.5" />{ta("edit")}</Button>
            </div>
          ))}
        </div>
      </div>
    )
  }

  const activeMenu = selectedMenu
  const roots = activeMenu.items.filter((item) => item.parentId === null).sort((a, b) => a.sortOrder - b.sortOrder)
  const children = (parentId: string) => activeMenu.items.filter((item) => item.parentId === parentId).sort((a, b) => a.sortOrder - b.sortOrder)
  const potentialParents = roots.filter((item) => item.id !== selectedMenuItemId)
  const selectedHasChildren = selectedMenuItem ? children(selectedMenuItem.id).length > 0 : false
  const draggedItem = draggedItemId ? activeMenu.items.find((item) => item.id === draggedItemId) ?? null : null
  const count = selectedMenu.placement === "unassigned" ? 0 : placementCounts[selectedMenu.placement]
  const placementConflict = count > 1

  function handleDragEnd(event: DragEndEvent) {
    setDraggedItemId(null)
    setNestingTargetId(null)
    const activeId = String(event.active.id)
    const overId = event.over ? String(event.over.id) : null
    if (!overId) return

    const activeItem = activeMenu.items.find((item) => item.id === activeId)
    const containerParentId = overId.startsWith("children:") ? overId.slice(9) : null
    if (activeItem && containerParentId && activeId !== containerParentId) {
      moveMenuItemTo(activeId, containerParentId, children(containerParentId).length)
      return
    }
    const overItem = activeMenu.items.find((item) => item.id === overId)
    if (!activeItem || !overItem) return

    if (event.delta.x > 18) {
      const parentId = overItem.parentId ?? overItem.id
      moveMenuItemTo(activeId, parentId, children(parentId).length)
      return
    }

    if (activeId === overId) return

    if (event.delta.x < -18 && activeItem.parentId) {
      const overRoot = overItem.parentId
        ? activeMenu.items.find((item) => item.id === overItem.parentId) ?? overItem
        : overItem
      const rootsWithoutActive = roots.filter((item) => item.id !== activeId)
      const rootIndex = rootsWithoutActive.findIndex((item) => item.id === overRoot.id)
      moveMenuItemTo(activeId, null, rootIndex < 0 ? rootsWithoutActive.length : rootIndex + 1)
      return
    }

    const targetParentId = activeItem.parentId
    const comparableOver = targetParentId === null && overItem.parentId
      ? activeMenu.items.find((item) => item.id === overItem.parentId) ?? overItem
      : overItem
    const siblings = activeMenu.items
      .filter((item) => item.parentId === targetParentId)
      .sort((a, b) => a.sortOrder - b.sortOrder)
    const overIndex = siblings.findIndex((item) => item.id === comparableOver.id)
    if (overIndex < 0) return
    moveMenuItemTo(activeId, targetParentId, overIndex)
  }

  function handleDragOver(event: DragOverEvent) {
    if (event.delta.x <= 18 || !event.over) {
      setNestingTargetId(null)
      return
    }
    const activeId = String(event.active.id)
    const overId = String(event.over.id)
    if (overId.startsWith("children:")) {
      setNestingTargetId(overId.slice(9))
      return
    }
    const overItem = activeMenu.items.find((item) => item.id === overId)
    const activeHasChildren = activeMenu.items.some((item) => item.parentId === activeId)
    const targetId = overItem?.parentId ?? overItem?.id ?? null
    setNestingTargetId(targetId && targetId !== activeId && !activeHasChildren ? targetId : null)
  }

  function ItemRow({ item }: { item: AdminMenuItem }) {
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: item.id })
    return (
      <div
        ref={setNodeRef}
        style={{ transform: CSS.Transform.toString(transform), transition }}
        className="relative"
      >
        <div className={`flex min-h-[58px] items-center justify-between gap-3 rounded-lg border p-3 transition-colors ${isDragging ? "border-dashed border-primary/60 bg-primary/5" : nestingTargetId === item.id ? "border-primary bg-primary/5 ring-2 ring-primary/30" : selectedMenuItemId === item.id ? "border-primary bg-card" : "border-border bg-card"}`}>
          <button type="button" className={`flex min-w-0 flex-1 items-center gap-3 text-left ${isDragging ? "invisible" : ""}`} onClick={() => setSelectedMenuItemId(item.id)}>
            <span {...attributes} {...listeners} className="touch-none cursor-grab active:cursor-grabbing"><GripVertical className="h-4 w-4 shrink-0 text-muted-foreground" /></span>
            <span className="min-w-0"><span className="block truncate text-sm font-medium">{item.label || ta("untitledItem")}</span><span className="block truncate text-xs text-muted-foreground">{destination(item)}</span></span>
          </button>
          <Button type="button" size="sm" variant="ghost" className={isDragging ? "invisible" : ""} onClick={() => removeMenuItem(item.id)}><Trash2 className="h-4 w-4" /></Button>
        </div>
      </div>
    )
  }

  function ChildList({ parent }: { parent: AdminMenuItem }) {
    const childItems = children(parent.id)
    const { setNodeRef, isOver } = useDroppable({ id: `children:${parent.id}` })
    const isTarget = nestingTargetId === parent.id && Boolean(draggedItemId)

    return (
      <SortableContext id={`children:${parent.id}`} items={childItems.map((item) => item.id)} strategy={verticalListSortingStrategy}>
        <div
          ref={setNodeRef}
          className={`ml-8 space-y-2 border-l pl-3 transition-all ${childItems.length || isTarget ? "mt-2" : ""} ${isTarget || isOver ? "min-h-12 border-primary" : childItems.length ? "border-border" : "min-h-0 border-transparent"}`}
        >
          {isTarget && childItems.length === 0 ? <div className="h-12 rounded-lg border-2 border-dashed border-primary/60 bg-primary/5" /> : null}
          {childItems.map((item) => <ItemRow key={item.id} item={item} />)}
        </div>
      </SortableContext>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <Button type="button" variant="outline" onClick={() => setSelectedMenuId(null)}><ArrowLeft className="mr-2 h-4 w-4" />{ta("backToMenus")}</Button>
        <div className="flex items-center gap-2">
          <Button type="button" variant="destructive" onClick={deleteSelectedMenu}><Trash2 className="mr-2 h-4 w-4" />{ta("delete")}</Button>
          <Button type="button" onClick={saveMenus} disabled={menuSaving}>{menuSaving ? ta("saving") : ta("saveMenu")}</Button>
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
        <h3 className="mb-4 text-base font-semibold">{ta("menuSettings")}</h3>
        <div className="grid gap-3 md:grid-cols-2">
          <label className="space-y-1 text-xs text-muted-foreground">{ta("menuName")}<input className="h-10 w-full rounded-md border border-border px-3 text-sm text-foreground" value={selectedMenu.name} onChange={(e) => updateSelectedMenu({ name: e.target.value })} /></label>
          <label className="space-y-1 text-xs text-muted-foreground">{ta("placement")}<select className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm text-foreground" value={selectedMenu.placement} onChange={(e) => updateSelectedMenu({ placement: e.target.value as AdminMenu["placement"] })}><option value="unassigned">{ta("notConnected")}</option><option value="header">{ta("headerLabel")}</option><option value="footer">{ta("footerLabel")}</option><option value="spotlight">{ta("spotlight")}</option></select></label>
        </div>
        {placementConflict ? <p className="mt-2 text-xs text-destructive">{ta("placementConflict")}</p> : null}
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between"><div><h3 className="text-base font-semibold">{ta("navigationItems")}</h3><p className="text-xs text-muted-foreground">{ta("navigationDragHelp")}</p></div><Button type="button" variant="outline" onClick={() => addMenuItem(null)}><Plus className="mr-2 h-4 w-4" />{ta("addItem")}</Button></div>
          <DndContext sensors={sensors} onDragStart={(event) => setDraggedItemId(String(event.active.id))} onDragOver={handleDragOver} onDragCancel={() => { setDraggedItemId(null); setNestingTargetId(null) }} onDragEnd={handleDragEnd}>
          <SortableContext id="root-menu-items" items={roots.map((item) => item.id)} strategy={verticalListSortingStrategy}>
          <div className="space-y-3">
            {roots.map((root) => <Fragment key={root.id}><ItemRow item={root} /><ChildList parent={root} /></Fragment>)}
            {roots.length === 0 ? <div className="rounded-xl border border-dashed border-border py-10 text-center text-sm text-muted-foreground"><FolderTree className="mx-auto mb-2 h-5 w-5" />{ta("addFirstNavigationItem")}</div> : null}
          </div>
          </SortableContext>
          <DragOverlay dropAnimation={null}>
            {draggedItem ? <div className="flex items-center justify-between gap-3 rounded-lg border border-primary bg-card p-3 opacity-90 shadow-xl"><div className="flex min-w-0 items-center gap-3"><GripVertical className="h-4 w-4 shrink-0 text-muted-foreground" /><span className="min-w-0"><span className="block truncate text-sm font-medium">{draggedItem.label || ta("untitledItem")}</span><span className="block truncate text-xs text-muted-foreground">{destination(draggedItem)}</span></span></div><Trash2 className="h-4 w-4" /></div> : null}
          </DragOverlay>
          </DndContext>
        </div>

        <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
          <h3 className="mb-4 text-base font-semibold">{selectedMenuItem ? ta("editItem") : ta("itemDetails")}</h3>
          {selectedMenuItem ? <div className="space-y-3">
            <label className="block space-y-1 text-xs text-muted-foreground">{ta("label")}<input className="h-10 w-full rounded-md border border-border px-3 text-sm text-foreground" value={selectedMenuItem.label} onChange={(e) => updateMenuItem(selectedMenuItem.id, { label: e.target.value })} /></label>
            <label className="block space-y-1 text-xs text-muted-foreground">{ta("parent")}<select disabled={selectedHasChildren} className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm text-foreground" value={selectedMenuItem.parentId ?? ""} onChange={(e) => moveMenuItemTo(selectedMenuItem.id, e.target.value || null, 999)}><option value="">{ta("noParent")}</option>{potentialParents.map((item) => <option key={item.id} value={item.id}>{item.label || ta("untitledItem")}</option>)}</select></label>
            <label className="block space-y-1 text-xs text-muted-foreground">{ta("type")}<select className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm text-foreground" value={selectedMenuItem.linkType} onChange={(e) => updateMenuItem(selectedMenuItem.id, { linkType: e.target.value as AdminMenuItem["linkType"] })}><option value="custom">{ta("customLink")}</option><option value="page">{ta("page")}</option><option value="collection">{ta("collection")}</option></select></label>
            {selectedMenuItem.linkType === "custom" ? <label className="block space-y-1 text-xs text-muted-foreground">{ta("link")}<input className="h-10 w-full rounded-md border border-border px-3 text-sm text-foreground" placeholder="/about or https://..." value={selectedMenuItem.href} onChange={(e) => updateMenuItem(selectedMenuItem.id, { href: e.target.value })} /></label> : null}
            {selectedMenuItem.linkType === "page" ? <label className="block space-y-1 text-xs text-muted-foreground">{ta("page")}<select className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm text-foreground" value={selectedMenuItem.pageSlug ?? ""} onChange={(e) => updateMenuItem(selectedMenuItem.id, { pageSlug: e.target.value || null })}><option value="">{ta("selectPage")}</option>{pages.map((page) => <option key={page.id} value={page.slug}>{page.title}</option>)}</select></label> : null}
            {selectedMenuItem.linkType === "collection" ? <label className="block space-y-1 text-xs text-muted-foreground">{ta("collection")}<select className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm text-foreground" value={selectedMenuItem.collectionSlug ?? ""} onChange={(e) => { const collectionSlug = e.target.value || null; const collection = collections.find((item) => item.slug === collectionSlug); updateMenuItem(selectedMenuItem.id, { collectionSlug, ...(!selectedMenuItem.label.trim() && collection ? { label: collection.title } : {}) }) }}><option value="">{ta("selectCollection")}</option>{collections.map((collection) => <option key={collection.slug} value={collection.slug}>{collection.title}</option>)}</select></label> : null}
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={selectedMenuItem.isActive} onChange={(e) => updateMenuItem(selectedMenuItem.id, { isActive: e.target.checked })} />{ta("active")}</label>
          </div> : <p className="text-sm text-muted-foreground">{ta("selectItemToEdit")}</p>}
        </div>
      </div>
      {menuMessage ? <p className="text-xs text-muted-foreground">{menuMessage}</p> : null}
    </div>
  )
}
