"use client"

import { useEffect, useState } from "react"
import Image from "next/image"
import { Pencil, Plus, Trash2, Upload } from "lucide-react"
import { AdminPagination, useAdminPagination } from "@/components/admin/admin-pagination"
import { AdminActionsMenu } from "@/components/admin/admin-actions-menu"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import type { CollectionForm, CollectionImage } from "@/components/admin/collections-screen"
import type { Collection } from "@/lib/types"
import { useTranslations } from "next-intl"

type Props = { collections: Collection[]; images: CollectionImage[]; form: CollectionForm; saving: boolean; uploading: boolean; message: string; onNew: () => void; onEdit: (collection: Collection) => void; onDelete: (id: string) => void; onChange: (patch: Partial<CollectionForm>) => void; onUpload: (file: File) => void; onSave: () => Promise<boolean> }

export function AdminCollectionsTab({ collections, images, form, saving, uploading, message, onNew, onEdit, onDelete, onChange, onUpload, onSave }: Props) {
  const { currentPage, paginatedItems, pageSize, showPagination, setCurrentPage } = useAdminPagination(collections, 12)
  const ta = useTranslations("admin")
  const [open, setOpen] = useState(false)
  const openNew = () => { onNew(); setOpen(true) }
  const openEdit = (collection: Collection) => { onEdit(collection); setOpen(true) }
  const save = async () => { if (await onSave()) setOpen(false) }
  useEffect(() => { const handler = () => openNew(); window.addEventListener("admin:create", handler); return () => window.removeEventListener("admin:create", handler) })

  return (
    <div className="-m-4 flex h-[calc(100%+2rem)] flex-col bg-card p-3 sm:-m-6 sm:h-[calc(100%+3rem)] sm:p-4 lg:-m-8 lg:h-[calc(100%+4rem)] lg:p-5">
      <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {collections.length === 0 ? <p className="px-2 py-3 text-xs text-muted-foreground">{ta("noCollectionsCreatedYet")}</p> : null}
        {paginatedItems.map((collection) => (
          <div key={collection.id || collection.slug} className="flex items-center justify-between rounded-xl border border-border p-3">
            <div className="flex min-w-0 items-center gap-3"><div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-md bg-secondary"><Image src={collection.image} alt={collection.title} fill className="object-cover" sizes="40px" /></div><div className="min-w-0"><p className="truncate font-medium">{collection.title}</p><p className="text-xs text-muted-foreground">/{collection.slug} • {collection.count} {ta("products").toLowerCase()}</p></div></div>
            {collection.id ? <><div className="hidden gap-2 sm:flex"><Button size="sm" variant="outline" onClick={() => openEdit(collection)}><Pencil className="mr-1 h-3.5 w-3.5" />{ta("edit")}</Button><Button size="sm" variant="destructive" onClick={() => onDelete(collection.id!)}><Trash2 className="mr-1 h-3.5 w-3.5" />{ta("delete")}</Button></div><AdminActionsMenu label={collection.title} actions={[{ label: ta("edit"), onSelect: () => openEdit(collection) }, { label: ta("delete"), destructive: true, onSelect: () => onDelete(collection.id!) }]} /></> : null}
          </div>
        ))}
      </div>
      {showPagination ? <AdminPagination currentPage={currentPage} totalItems={collections.length} pageSize={pageSize} onPageChange={setCurrentPage} /> : null}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader><DialogTitle>{ta(form.id ? "editCollection" : "newCollection")}</DialogTitle><DialogDescription>{ta("setTheCollectionDetailsAndChooseAnExistingImageOrUploadANewOne")}</DialogDescription></DialogHeader>
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2"><input className="h-10 rounded-md border border-border px-3 text-sm" placeholder={ta("title")} value={form.title} onChange={(e) => onChange({ title: e.target.value })} /><input className="h-10 rounded-md border border-border px-3 text-sm" placeholder={ta("urlSlug")} value={form.slug} onChange={(e) => onChange({ slug: e.target.value })} /></div>
            <input className="h-10 w-full rounded-md border border-border px-3 text-sm" placeholder={ta("subtitle")} value={form.subtitle} onChange={(e) => onChange({ subtitle: e.target.value })} />
            <textarea className="h-24 w-full rounded-md border border-border px-3 py-2 text-sm" placeholder={ta("description")} value={form.description} onChange={(e) => onChange({ description: e.target.value })} />
            <div className="space-y-3 rounded-lg border border-border p-3">
              <div className="flex items-center justify-between"><p className="text-sm font-medium">{ta("collectionImage")}</p><Button type="button" size="sm" variant="outline" asChild><label className="cursor-pointer"><Upload className="mr-1 h-3.5 w-3.5" />{ta(uploading ? "uploading" : "uploadNew")}<input type="file" accept="image/*" className="hidden" disabled={uploading} onChange={(e) => { const file = e.target.files?.[0]; if (file) onUpload(file); e.currentTarget.value = "" }} /></label></Button></div>
              <div className="grid max-h-72 grid-cols-3 gap-2 overflow-y-auto sm:grid-cols-5">
                {images.map((image) => <button key={image.id} type="button" className={`relative aspect-square overflow-hidden rounded-md border-2 ${form.image.split("?")[0] === image.url.split("?")[0] ? "border-accent" : "border-transparent"}`} onClick={() => onChange({ image: `/api/uploads/${image.id}` })}><Image src={image.url} alt={image.name} fill className="object-cover" sizes="120px" /><span className="absolute inset-x-0 bottom-0 truncate bg-black/60 px-1 py-0.5 text-[10px] text-white">{image.name}</span></button>)}
              </div>
              {form.image ? <div className="flex items-center gap-3 rounded-md bg-muted p-2"><div className="relative h-16 w-16 overflow-hidden rounded"><Image src={form.image} alt={ta("selectedCollectionImage")} fill className="object-cover" sizes="64px" /></div><span className="text-xs text-muted-foreground">{ta("selectedImage")}</span></div> : null}
            </div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.isActive} onChange={(e) => onChange({ isActive: e.target.checked })} />{ta("active")}</label>
            <div className="flex items-center gap-2"><Button type="button" disabled={saving || uploading} onClick={() => void save()}>{saving ? ta("saving") : form.id ? ta("updateCollection") : ta("createCollection")}</Button>{form.id ? <Button type="button" variant="destructive" onClick={() => onDelete(form.id!)}><Trash2 className="mr-1 h-3.5 w-3.5" />{ta("delete")}</Button> : null}</div>
            {message ? <p className="text-xs text-muted-foreground">{message}</p> : null}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
