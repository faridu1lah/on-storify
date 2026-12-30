"use client"

import { useEffect, useState } from "react"
import { CustomPagePreviewView } from "@/components/pages/custom-page-preview-view"

type PreviewPayload = {
  title: string
  slug: string
  heroImage: string
  heroDescription: string
  content: string
  isFullWidth: boolean
  showHero: boolean
}

const EMPTY_PREVIEW: PreviewPayload = {
  title: "Page title",
  slug: "preview",
  heroImage: "",
  heroDescription: "",
  content: "<p></p>",
  isFullWidth: false,
  showHero: true,
}

export function AdminPagePreviewClient() {
  const [page, setPage] = useState<PreviewPayload>(EMPTY_PREVIEW)

  useEffect(() => {
    function handleMessage(event: MessageEvent) {
      if (event.origin !== window.location.origin) return
      const data = event.data as { type?: string; payload?: PreviewPayload } | null
      if (data?.type !== "page-preview:update" || !data.payload) return
      setPage({
        title: data.payload.title || "Page title",
        slug: data.payload.slug || "preview",
        heroImage: data.payload.heroImage || "",
        heroDescription: data.payload.heroDescription || "",
        content: data.payload.content || "<p></p>",
        isFullWidth: Boolean(data.payload.isFullWidth),
        showHero: data.payload.showHero !== false,
      })
    }

    window.addEventListener("message", handleMessage)
    window.parent.postMessage({ type: "page-preview:ready" }, window.location.origin)
    return () => window.removeEventListener("message", handleMessage)
  }, [])

  return <CustomPagePreviewView {...page} />
}
