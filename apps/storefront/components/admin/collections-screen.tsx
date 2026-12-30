"use client"

import { useState } from "react"
import { AdminCollectionsTab } from "@/components/admin/tabs/collections-tab"
import type { Collection } from "@/lib/types"
import { slugify } from "@/lib/utils"
import { useTranslations } from "next-intl"

export type CollectionImage = { id: string; url: string; name: string }
export type CollectionForm = {
  id: string | null
  slug: string
  title: string
  subtitle: string
  description: string
  image: string
  isActive: boolean
}

const emptyForm = (): CollectionForm => ({ id: null, slug: "", title: "", subtitle: "", description: "", image: "", isActive: true })

export function AdminCollectionsScreen({ initialCollections, initialImages }: { initialCollections: Collection[]; initialImages: CollectionImage[] }) {
  const ta = useTranslations("admin")
  const [collections, setCollections] = useState(initialCollections)
  const [images, setImages] = useState(initialImages)
  const [form, setForm] = useState<CollectionForm>(emptyForm)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [message, setMessage] = useState("")

  function newCollection() { setForm(emptyForm()); setMessage("") }
  function editCollection(collection: Collection) {
    setForm({ id: collection.id ?? null, slug: collection.slug, title: collection.title, subtitle: collection.subtitle, description: collection.description, image: collection.image, isActive: collection.isActive ?? true })
    setMessage("")
  }
  function changeForm(patch: Partial<CollectionForm>) {
    setForm((current) => {
      const next = { ...current, ...patch }
      if (patch.title !== undefined && !current.id && (!current.slug || current.slug === slugify(current.title))) next.slug = slugify(patch.title)
      return next
    })
  }

  async function refreshCollections() {
    const response = await fetch("/api/admin/collections", { cache: "no-store" }).catch(() => null)
    if (response?.ok) {
      const data = await response.json() as { collections?: Collection[] }
      if (Array.isArray(data.collections)) setCollections(data.collections)
    }
  }

  async function saveCollection() {
    if (!form.title.trim() || !form.slug.trim() || !form.subtitle.trim() || !form.description.trim() || !form.image) {
      setMessage(ta("completeCollectionFields"))
      return false
    }
    setSaving(true); setMessage("")
    const { id, ...collectionData } = form
    const response = await fetch("/api/admin/collections", {
      method: id ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...(id ? { id } : {}), ...collectionData, slug: slugify(form.slug) }),
    }).catch(() => null)
    setSaving(false)
    if (!response?.ok) {
      const data = await response?.json().catch(() => null) as { error?: string } | null
      setMessage(data?.error ?? "Failed to save collection.")
      return false
    }
    await refreshCollections()
    return true
  }

  async function uploadImage(file: File) {
    if (file.size > 4 * 1024 * 1024) { setMessage(ta("imageTooLarge4Mb")); return }
    setUploading(true); setMessage("")
    const body = new FormData(); body.append("file", file)
    const response = await fetch("/api/admin/uploads", { method: "POST", body }).catch(() => null)
    setUploading(false)
    if (!response?.ok) { setMessage(ta("uploadFailed")); return }
    const image = await response.json() as CollectionImage
    setImages((current) => [image, ...current.filter((item) => item.id !== image.id)])
    changeForm({ image: image.url })
  }

  async function removeCollection(collectionId: string) {
    const response = await fetch("/api/admin/collections", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ collectionId }) }).catch(() => null)
    if (!response?.ok) { setMessage(ta("collectionDeleteFailed")); return }
    setCollections((current) => current.filter((collection) => collection.id !== collectionId))
  }

  return <AdminCollectionsTab collections={collections} images={images} form={form} saving={saving} uploading={uploading} message={message} onNew={newCollection} onEdit={editCollection} onDelete={(id) => void removeCollection(id)} onChange={changeForm} onUpload={(file) => void uploadImage(file)} onSave={saveCollection} />
}
