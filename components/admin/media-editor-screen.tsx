"use client"

import { useRouter } from "next/navigation"
import { useEffectEvent } from "react"
import { useEffect, useId, useRef, useState } from "react"
import Link from "next/link"
import { ArrowLeft, ImagePlus, Upload } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useTranslations } from "next-intl"

type AdminUploadedImage = {
  id: string
  url: string
  name: string
  width: number
  height: number
  createdAt: string
}

type SavedImageData = {
  name?: string
  extension?: string
  fullName?: string
  imageBase64?: string
  imageCanvas?: HTMLCanvasElement
  mimeType?: string
}

const MEDIA_SOURCE_MAX_BYTES = 10 * 1024 * 1024
const MEDIA_UPLOAD_MAX_BYTES = 4 * 1024 * 1024
const FILEROBOT_EDITOR_CDN = "/packages/filerobot-image-editor.min.js";
const FIE_TABS = {
  ADJUST: "Adjust",
  FILTERS: "Filters",
  ANNOTATE: "Annotate",
  RESIZE: "Resize",
  WATERMARK: "Watermark",
} as const
const FIE_TOOLS = {
  CROP: "Crop",
} as const
const SHOP_EDITOR_THEME = {
  palette: {
    "bg-secondary": "#f8f3ee",
    "bg-primary-active": "#f4e7d3",
    "accent-primary": "#771b34",
    "accent-primary-hover": "#8d2744",
    "accent-primary-active": "#5f162a",
    "icons-primary": "#771b34",
    "icons-secondary": "#c9a96e",
    "icons-muted": "#8f8178",
    "borders-secondary": "#e8ddd1",
    "text-primary": "#1a1210",
    "text-secondary": "#6b5e54",
    "text-placeholder": "#9b8d83",
    error: "#b9212e",
    success: "#2e8b57",
    warning: "#c98b2b",
  },
  typography: {
    fontFamily: '"Playfair Display", Inter, Arial, sans-serif',
  },
} as const

type FilerobotEditorInstance = {
  render: () => void
  terminate: () => void
}

type FilerobotEditorConstructor = new (
  container: HTMLElement,
  config: Record<string, unknown>,
) => FilerobotEditorInstance

declare global {
  interface Window {
    FilerobotImageEditor?: FilerobotEditorConstructor
  }
}

let filerobotScriptPromise: Promise<FilerobotEditorConstructor> | null = null

function loadFilerobotEditor() {
  if (window.FilerobotImageEditor) return Promise.resolve(window.FilerobotImageEditor)
  if (filerobotScriptPromise) return filerobotScriptPromise

  filerobotScriptPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script")
    script.src = FILEROBOT_EDITOR_CDN
    script.async = true
    script.onload = () => {
      if (window.FilerobotImageEditor) resolve(window.FilerobotImageEditor)
      else reject(new Error("Image editor failed to initialize."))
    }
    script.onerror = () => reject(new Error("Image editor failed to load."))
    document.head.appendChild(script)
  })

  return filerobotScriptPromise
}

function slugifyFileName(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
}

function canvasToBlob(canvas: HTMLCanvasElement, mimeType: string, quality?: number) {
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mimeType, quality))
}

export function AdminMediaEditorScreen({ image }: { image?: AdminUploadedImage | null }) {
  const ta = useTranslations("admin")
  const [source, setSource] = useState(image?.url ?? "")
  const [objectUrl, setObjectUrl] = useState<string | null>(null)
  const [name, setName] = useState(image?.name ?? "Shop image")
  const [message, setMessage] = useState("")
  const [uploading, setUploading] = useState(false)
  const [dragging, setDragging] = useState(false)
  const router = useRouter()
  const fileInputId = useId()
  const nameRef = useRef(name)
  const editorContainerRef = useRef<HTMLDivElement>(null)

  const saveFromEditor = useEffectEvent(handleEditorSave)

  useEffect(() => {
    nameRef.current = name
  }, [name])

  useEffect(() => {
    if (!source || !editorContainerRef.current) return

    let editor: FilerobotEditorInstance | null = null
    let cancelled = false

    void loadFilerobotEditor()
      .then((Editor) => {
        if (cancelled || !editorContainerRef.current) return
        editor = new Editor(editorContainerRef.current, {
          source,
          theme: SHOP_EDITOR_THEME,
          onSave: (savedImageData: SavedImageData) => void saveFromEditor(savedImageData),
          closeAfterSave: false,
          useBackendTranslations: false,
          defaultSavedImageName: nameRef.current.trim() || "shop-image",
          defaultSavedImageType: "webp",
          defaultSavedImageQuality: 0.85,
          previewPixelRatio: 2,
          savingPixelRatio: 1,
          previewBgColor: "#771b34",
          tabsIds: [FIE_TABS.ADJUST, FIE_TABS.ANNOTATE, FIE_TABS.RESIZE, FIE_TABS.WATERMARK],
          defaultTabId: FIE_TABS.ADJUST,
          defaultToolId: FIE_TOOLS.CROP,
          annotationsCommon: { fill: "#771b34" },
          Rotate: { angle: 90, componentType: "slider" },
          Crop: { ratio: "custom", autoResize: true },
          Text: {
            text: nameRef.current.trim() || "Image",
            fonts: ["Playfair Display", "Inter", "Arial"],
          },
        })
        editor.render()
      })
      .catch((error: unknown) => {
        if (!cancelled) setMessage(error instanceof Error ? error.message : "Image editor failed to load.")
      })

    return () => {
      cancelled = true
      editor?.terminate()
    }
  }, [source])

  useEffect(() => {
    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [objectUrl])

  function handleFileChange(file: File) {
    if (file.size > MEDIA_SOURCE_MAX_BYTES) {
      setMessage(ta("sourceImageTooLarge"))
      return
    }

    if (objectUrl) URL.revokeObjectURL(objectUrl)
    const nextObjectUrl = URL.createObjectURL(file)
    setObjectUrl(nextObjectUrl)
    setSource(nextObjectUrl)
    setName(file.name.replace(/\.[^/.]+$/, "") || "Shop image")
    setMessage("")
  }

  async function handleFiles(files: FileList | File[]) {
    const images = Array.from(files).filter((file) => file.type.startsWith("image/"))
    if (!images.length) {
      setMessage(ta("chooseImageFiles"))
      return
    }

    if (images.length === 1 || image) {
      handleFileChange(images[0])
      return
    }

    const oversized = images.find((file) => file.size > MEDIA_UPLOAD_MAX_BYTES)
    if (oversized) {
      setMessage(`${oversized.name} is too large. Max 4MB per image.`)
      return
    }

    setUploading(true)
    setMessage(`Uploading ${images.length} images...`)
    try {
      await Promise.all(
        images.map((file) => uploadMediaFile(file, file.name.replace(/\.[^/.]+$/, "") || "Shop image")),
      )
      router.push("/admin/media")
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Upload failed.")
      setUploading(false)
    }
  }

  async function uploadMediaFile(file: File, nextName: string) {
    const body = new FormData()
    body.append("file", file)
    body.append("name", nextName)
    if (image?.id) {
      body.append("id", image.id)
    }

    const response = await fetch("/api/admin/uploads", {
      method: image?.id ? "PATCH" : "POST",
      body,
    }).catch(() => null)

    if (!response?.ok) {
      const payload = (await response?.json().catch(() => null)) as { error?: string } | null
      throw new Error(payload?.error || "Upload failed.")
    }
  }

  async function buildUploadBlob(savedImageData: SavedImageData) {
    if (savedImageData.imageBase64) {
      const base64Blob = await fetch(savedImageData.imageBase64).then((response) => response.blob())
      if (base64Blob.size <= MEDIA_UPLOAD_MAX_BYTES) {
        return base64Blob
      }
    }

    if (savedImageData.imageCanvas) {
      const mimeType = savedImageData.mimeType || "image/webp"
      const qualities = [0.85, 0.78, 0.72, 0.64, 0.56]

      for (const quality of qualities) {
        const blob = await canvasToBlob(savedImageData.imageCanvas, mimeType, quality)
        if (blob && blob.size <= MEDIA_UPLOAD_MAX_BYTES) {
          return blob
        }
      }

      const fallback = await canvasToBlob(savedImageData.imageCanvas, mimeType, 0.5)
      if (fallback) return fallback
    }

    if (savedImageData.imageBase64) {
      return fetch(savedImageData.imageBase64).then((response) => response.blob())
    }

    return null
  }

  async function handleEditorSave(savedImageData: SavedImageData) {
    const callbackName =
      savedImageData.name?.trim() ||
      savedImageData.fullName?.replace(/\.[^/.]+$/, "").trim() ||
      nameRef.current.trim()
    const cleanName = callbackName || "Shop image"
    setUploading(true)
    setMessage("")

    try {
      const blob = await buildUploadBlob(savedImageData)

      if (!blob) {
        throw new Error("Failed to prepare edited image.")
      }

      if (blob.size > MEDIA_UPLOAD_MAX_BYTES) {
        throw new Error("Saved image is still too large. Try a smaller image or fewer edits.")
      }

      const extension = (savedImageData.extension || blob.type.split("/")[1] || "webp").replace(/^\.+/, "")
      const fileName = `${slugifyFileName(cleanName) || "shop-image"}.${extension}`
      const file = new File([blob], fileName, { type: blob.type || savedImageData.mimeType || "image/webp" })

      await uploadMediaFile(file, cleanName)
      router.push("/admin/media")
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Save failed.")
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="flex h-[calc(100vh-6.75rem)] min-h-0 flex-col gap-3 overflow-hidden lg:-mx-5 lg:-mt-5">
      <div className="shrink-0 rounded-xl border border-border bg-card px-3 py-2 shadow-sm">
        <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-3">
            <Button asChild type="button" variant="outline" size="icon">
              <Link href="/admin/media">
                <ArrowLeft className="h-4 w-4" />
              </Link>
            </Button>
            <div>
              <h1 className="text-lg font-semibold">{image ? image.name : "Upload media image"}</h1>
            </div>
          </div>
        </div>
        {message ? <p className="mt-3 text-sm text-destructive">{message}</p> : null}
        {uploading ? <p className="mt-3 text-sm text-muted-foreground">{ta("savingImage")}</p> : null}
      </div>

      <div className="h-full w-full overflow-hidden rounded-xl border border-border bg-white">
      {source ? (
        <div ref={editorContainerRef} className="h-full w-full" />
      ) : (

          <label
              htmlFor={fileInputId}
              onDragEnter={(event) => { event.preventDefault(); setDragging(true) }}
              onDragOver={(event) => { event.preventDefault(); setDragging(true) }}
              onDragLeave={(event) => { event.preventDefault(); setDragging(false) }}
              onDrop={(event) => {
                event.preventDefault()
                setDragging(false)
                void handleFiles(event.dataTransfer.files)
              }}
              className={`flex h-full min-h-105 cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed px-6 text-center transition-colors ${dragging ? "border-primary bg-primary/5" : "border-[#d8cdc2] bg-white/70"}`}
          >
            <input
                id={fileInputId}
                type="file"
                accept="image/*"
                multiple={!image}
                className="sr-only"
                onChange={(event) => {
                  if (event.target.files?.length) void handleFiles(event.target.files)
                  event.target.value = ""
                }}
            />
            <ImagePlus className="h-8 w-8 text-primary" />
            <span className="mt-4 text-lg font-semibold text-foreground">{ta("dropImages")}</span>
            <span className="mt-2 max-w-md text-sm text-muted-foreground">
          One image opens in the editor. Multiple images upload immediately.
        </span>
          </label>
      )}
  </div>
    </div>
  )
}
