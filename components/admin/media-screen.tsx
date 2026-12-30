"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { AdminMediaTab } from "@/components/admin/tabs/media-tab"

type AdminUploadedImage = {
  id: string
  url: string
  name: string
  width: number
  height: number
  createdAt: string
}

export function AdminMediaScreen({ initialImages }: { initialImages: AdminUploadedImage[] }) {
  const router = useRouter()
  const [mediaImages, setMediaImages] = useState(initialImages)
  const [mediaLoading, setMediaLoading] = useState(false)
  const [mediaMessage, setMediaMessage] = useState("")

  async function removeMediaImage(imageId: string) {
    const response = await fetch("/api/admin/uploads", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: imageId }),
    }).catch(() => null)

    if (!response?.ok) return
    setMediaImages((prev) => prev.filter((img) => img.id !== imageId))
  }

  return (
    <AdminMediaTab
      mediaMessage={mediaMessage}
      mediaLoading={mediaLoading}
      mediaImages={mediaImages}
      onOpenUploadDialog={() => router.push("/admin/media/new")}
      onOpenEditDialog={(image) => router.push(`/admin/media/${image.id}`)}
      onDeleteImage={(imageId) => void removeMediaImage(imageId)}
    />
  )
}
