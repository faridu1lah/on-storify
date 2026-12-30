"use client"

import { useState } from "react"
import { AdminPagesTab } from "@/components/admin/tabs/pages-tab"

type AdminCustomPage = {
  id: string
  slug: string
  title: string
  heroImage: string
  heroDescription: string
  content: string
  isPublished: boolean
  isHomePage: boolean
  createdAt?: string
  updatedAt?: string
}

export function AdminPagesScreen({ initialPages }: { initialPages: AdminCustomPage[] }) {
  const [pages, setPages] = useState(() =>
    initialPages.map((page) => ({
      ...page,
      createdAt: page.createdAt ?? "",
      updatedAt: page.updatedAt ?? "",
    }))
  )

  async function deletePage(pageId: string) {
    const response = await fetch("/api/admin/pages", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pageId }),
    }).catch(() => null)

    if (!response?.ok) return
    setPages((prev) => prev.filter((page) => page.id !== pageId))
  }

  return <AdminPagesTab pages={pages} onDeletePage={(pageId) => void deletePage(pageId)} />
}
