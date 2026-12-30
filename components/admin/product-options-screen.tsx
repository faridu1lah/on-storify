"use client"

import {useEffect, useState} from "react"
import {Pencil, Plus, Trash2} from "lucide-react"
import {AdminActionsMenu} from "@/components/admin/admin-actions-menu"
import {AdminPagination, useAdminPagination} from "@/components/admin/admin-pagination"
import {Button} from "@/components/ui/button"
import {Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle} from "@/components/ui/dialog"
import type {ProductOption, ProductOptionType, ProductOptionValue} from "@/lib/types"
import { useTranslations } from "next-intl"

export function ProductOptionsScreen({initialOptions}: {initialOptions: ProductOption[]}) {
    const ta = useTranslations("admin")
    const [items, setItems] = useState(initialOptions)
    const [editingId, setEditingId] = useState<string | null>(null)
    const [name, setName] = useState("")
    const [type, setType] = useState<ProductOptionType>("text")
    const [values, setValues] = useState<ProductOptionValue[]>([])
    const [dialogOpen, setDialogOpen] = useState(false)
    const [saving, setSaving] = useState(false)
    const {currentPage, paginatedItems, pageSize, showPagination, setCurrentPage} = useAdminPagination(items, 12)

    function openNew() {
        setEditingId(null)
        setName("")
        setType("text")
        setValues([{id: crypto.randomUUID(), label: ""}])
        setDialogOpen(true)
    }

    useEffect(() => { const handler = () => openNew(); window.addEventListener("admin:create", handler); return () => window.removeEventListener("admin:create", handler) })

    function openEdit(item: ProductOption) {
        setEditingId(item.id)
        setName(item.name)
        setType(item.type)
        setValues(item.values)
        setDialogOpen(true)
    }

    async function save() {
        const cleanValues = values.map((value) => ({...value, label: value.label.trim(), colorCode: type === "color" ? value.colorCode : undefined})).filter((value) => value.label)
        setSaving(true)
        const response = await fetch("/api/admin/product-options", {
            method: "POST",
            headers: {"Content-Type": "application/json"},
            body: JSON.stringify({id: editingId ?? undefined, name: name.trim(), type, values: cleanValues}),
        })
        setSaving(false)
        if (!response.ok) return

        const data = await response.json() as {id: string}
        const saved = {id: data.id, name: name.trim(), type, values: cleanValues}
        setItems((current) => editingId
            ? current.map((item) => item.id === editingId ? saved : item)
            : [...current, saved])
        setDialogOpen(false)
    }

    async function remove(id: string) {
        const response = await fetch("/api/admin/product-options", {
            method: "DELETE",
            headers: {"Content-Type": "application/json"},
            body: JSON.stringify({id}),
        })
        if (!response.ok) return
        setItems((current) => current.filter((item) => item.id !== id))
        if (editingId === id) setDialogOpen(false)
    }

    return (
        <div className="-m-4 flex h-[calc(100%+2rem)] flex-col bg-card p-3 sm:-m-6 sm:h-[calc(100%+3rem)] sm:p-4 lg:-m-8 lg:h-[calc(100%+4rem)] lg:p-5">
            <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {items.length === 0 ? <p className="px-2 py-3 text-xs text-muted-foreground">{ta("noProductOptionsCreatedYet")}</p> : null}
                {paginatedItems.map((item) => (
                    <div key={item.id} className="flex items-center justify-between rounded-lg border border-border px-2.5 py-2">
                        <div>
                            <p className="font-medium">{item.name}</p>
                            <p className="text-xs text-muted-foreground">{item.values.map((value) => value.label).join(", ")}</p>
                        </div>
                        <div className="hidden gap-2 sm:flex">
                            <Button size="sm" variant="outline" onClick={() => openEdit(item)}>
                                <Pencil className="mr-1 h-3.5 w-3.5"/> {ta("edit")}
                            </Button>
                            <Button size="sm" variant="destructive" onClick={() => void remove(item.id)}>
                                <Trash2 className="mr-1 h-3.5 w-3.5"/> {ta("delete")}
                            </Button>
                        </div>
                        <AdminActionsMenu
                            label={`Actions for ${item.name}`}
                            actions={[
                                {label: ta("edit"), onSelect: () => openEdit(item)},
                                {label: ta("delete"), destructive: true, onSelect: () => void remove(item.id)},
                            ]}
                        />
                    </div>
                ))}
            </div>

            {showPagination ? <AdminPagination currentPage={currentPage} totalItems={items.length} pageSize={pageSize} onPageChange={setCurrentPage}/> : null}

            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                <DialogContent className="max-h-[90dvh] overflow-hidden sm:max-w-lg">
                    <DialogHeader>
                        <DialogTitle>{ta(editingId ? "editProductOption" : "newProductOption")}</DialogTitle>
                        <DialogDescription>
                            {editingId ? ta("updateTheOptionAndItsAvailableValues") : ta("createAnOptionThatCanBeUsedForProductVariants")}
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4">
                        <input className="h-10 w-full rounded-md border border-border px-3 text-sm" placeholder={ta("optionNameEGSize")} value={name} onChange={(event) => setName(event.target.value)}/>
                        <select className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm" value={type} onChange={(event) => setType(event.target.value as ProductOptionType)}>
                            <option value="text">{ta("text")}</option>
                            <option value="color">{ta("color")}</option>
                        </select>
                        <div className="max-h-[45dvh] space-y-2 overflow-y-auto pr-1">
                            {values.map((value, index) => (
                                <div
                                    key={value.id}
                                    className="grid items-center gap-1.5"
                                    style={{gridTemplateColumns: type === "color" ? "40px minmax(0, 1fr) 82px 36px" : "minmax(0, 1fr) 36px"}}
                                >
                                    {type === "color" ? (
                                        <input type="color" className="h-9 w-10 cursor-pointer rounded-md border border-border bg-background p-1" value={value.colorCode || "#000000"} onChange={(event) => setValues((current) => current.map((item, itemIndex) => itemIndex === index ? {...item, colorCode: event.target.value} : item))}/>
                                    ) : null}
                                    <input className="h-9 min-w-0 rounded-md border border-border px-2 text-sm" placeholder={ta("value")} value={value.label} onChange={(event) => setValues((current) => current.map((item, itemIndex) => itemIndex === index ? {...item, label: event.target.value} : item))}/>
                                    {type === "color" ? <input className="h-9 min-w-0 rounded-md border border-border px-2 text-xs" placeholder="#000000" value={value.colorCode || ""} onChange={(event) => setValues((current) => current.map((item, itemIndex) => itemIndex === index ? {...item, colorCode: event.target.value} : item))}/> : null}
                                    <Button type="button" size="icon" variant="outline" className="h-9 w-9 shrink-0" onClick={() => setValues((current) => current.filter((_, itemIndex) => itemIndex !== index))}><Trash2 className="h-4 w-4"/></Button>
                                </div>
                            ))}
                        </div>
                        <Button type="button" size="sm" variant="outline" className="w-fit" onClick={() => setValues((current) => [...current, {id: crypto.randomUUID(), label: "", colorCode: type === "color" ? "#000000" : undefined}])}>
                            <Plus className="mr-1 h-3.5 w-3.5"/> {ta("addValue")}
                        </Button>
                        <div className="flex flex-wrap gap-2">
                            <Button type="button" onClick={() => void save()} disabled={saving || !name.trim() || !values.some((value) => value.label.trim())}>
                                {saving ? ta("saving") : ta(editingId ? "updateOption" : "createOption")}
                            </Button>
                            {editingId ? (
                                <Button type="button" variant="destructive" onClick={() => void remove(editingId)}>
                                    <Trash2 className="mr-1 h-3.5 w-3.5"/> {ta("delete")}
                                </Button>
                            ) : null}
                        </div>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    )
}
