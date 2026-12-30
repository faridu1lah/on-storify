"use client"

import { useState } from "react"
import Image from "next/image"
import { useRouter } from "next/navigation"
import { Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { Collection } from "@/lib/types"
import { slugify } from "@/lib/utils"
import { useTranslations } from "next-intl"

type CollectionFormProps = {
  initialCollection?: Collection
}

export function CollectionFormPage({ initialCollection }: CollectionFormProps) {
  const ta = useTranslations("admin")
  const router = useRouter()
  const [submitting, setSubmitting] = useState(false)
  const [uploadingImage, setUploadingImage] = useState(false)
  const [imageMessage, setImageMessage] = useState("")
  const [form, setForm] = useState({
    slug: initialCollection?.slug ?? "",
    title: initialCollection?.title ?? "",
    subtitle: initialCollection?.subtitle ?? "",
    description: initialCollection?.description ?? "",
    image: initialCollection?.image ?? "",
    isActive: initialCollection?.isActive ?? true,
  })

  function onTitleChange(value: string) {
    setForm((prev) => ({
      ...prev,
      title: value,
      slug: slugify(value),
    }))
  }

  function extractUploadId(url: string): string | null {
    const match = url.match(/^\/api\/uploads\/([0-9a-f-]{36})$/i)
    return match?.[1] ?? null
  }

  async function handleImageUpload(file: File) {
    const maxSize = 4 * 1024 * 1024
    if (file.size > maxSize) {
      setImageMessage("Image too large. Max 4MB.")
      return
    }

    setUploadingImage(true)
    setImageMessage("")
    const body = new FormData()
    body.append("file", file)

    const response = await fetch("/api/admin/uploads", {
      method: "POST",
      body,
    })

    setUploadingImage(false)
    if (!response.ok) {
      setImageMessage("Upload failed.")
      return
    }

    const data = (await response.json()) as { url?: string }
    const uploadedUrl = data.url
    if (typeof uploadedUrl !== "string" || uploadedUrl.length === 0) {
      setImageMessage("Upload failed.")
      return
    }
    setForm((prev) => ({ ...prev, image: uploadedUrl }))
  }

  async function removeImage() {
    const current = form.image
    setForm((prev) => ({ ...prev, image: "" }))
    const imageId = extractUploadId(current)
    if (!imageId) return

    await fetch("/api/admin/uploads", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: imageId }),
    }).catch(() => null)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!form.image) {
      setImageMessage("Please upload a collection image before saving.")
      return
    }

    setSubmitting(true)

    const response = await fetch("/api/admin/collections", {
      method: initialCollection?.id ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(initialCollection?.id ? { id: initialCollection.id, ...form } : form),
    })

    setSubmitting(false)
    if (response.ok) {
      router.push("/admin/collections")
      router.refresh()
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 rounded-2xl bg-card p-5 shadow-sm">
      <h2 className="text-lg font-semibold">{initialCollection?.id ? "Edit Collection" : "New Collection"}</h2>

      <input className="h-10 w-full rounded-md border border-border px-3" placeholder={ta("title")} value={form.title} onChange={(e) => onTitleChange(e.target.value)} required />
      <input className="h-10 w-full rounded-md border border-border px-3" placeholder={ta("subtitle")} value={form.subtitle} onChange={(e) => setForm({ ...form, subtitle: e.target.value })} required />
      <textarea className="h-24 w-full rounded-md border border-border px-3 py-2" placeholder={ta("description")} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} required />
      <div className="space-y-2 rounded-md border border-border p-3">
        <label className="text-xs font-medium text-muted-foreground">{ta("collectionImage")}</label>
        {form.image ? (
          <div className="space-y-2">
            <div className="relative h-44 w-full overflow-hidden rounded-md bg-secondary">
              <Image src={form.image} alt={form.title || "Collection image"} fill className="object-cover" sizes="(max-width: 1024px) 100vw, 700px" />
            </div>
            <div className="flex justify-end">
              <Button type="button" variant="outline" size="sm" onClick={() => void removeImage()}>
                <Trash2 className="mr-1 h-3.5 w-3.5" />
                Remove
              </Button>
            </div>
          </div>
        ) : null}
        <input
          type="file"
          accept="image/*"
          className="h-10 w-full rounded-md border border-border px-3 py-2 text-sm"
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) void handleImageUpload(file)
          }}
        />
        <p className="text-xs text-muted-foreground">
          {uploadingImage ? "Uploading image..." : "Upload one image (max 4MB)."}
        </p>
        {imageMessage ? <p className="text-xs text-muted-foreground">{imageMessage}</p> : null}
      </div>
      <label className="flex items-center gap-2 text-sm text-muted-foreground">
        <input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />
        Active
      </label>

      <div className="flex gap-2">
        <Button type="submit" disabled={submitting}>{submitting ? "Saving..." : initialCollection?.id ? "Update Collection" : "Create Collection"}</Button>
        <Button type="button" variant="outline" onClick={() => router.push("/admin/collections")}>{ta("cancel")}</Button>
      </div>
    </form>
  )
}
