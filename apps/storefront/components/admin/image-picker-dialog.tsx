"use client"

import ShopImage from "next/image"
import { type ReactNode, useMemo, useState } from "react"
import { Check, ImageIcon, Search, Trash2, Upload } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { useTranslations } from "next-intl"

type ImageOption = { text: string; value: string }

export function ImagePickerDialog({ value, items, onChange, trigger }: { value: string; items: ImageOption[]; onChange: (value: string) => void; trigger?: ReactNode }) {
  const ta = useTranslations("admin")
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [uploading, setUploading] = useState(false)
  const [localItems, setLocalItems] = useState<ImageOption[]>([])
  const images = useMemo(() => {
    const unique = new Map([...localItems, ...items].filter((item) => item.value).map((item) => [item.value, item]))
    return [...unique.values()].filter((item) => item.text.toLowerCase().includes(query.toLowerCase()))
  }, [items, localItems, query])
  const selected = [...localItems, ...items].find((item) => item.value === value)

  async function upload(file: File) {
    setUploading(true)
    const body = new FormData()
    body.append("file", file)
    const response = await fetch("/api/admin/uploads", { method: "POST", body }).catch(() => null)
    setUploading(false)
    if (!response?.ok) return
    const image = await response.json() as { url: string; name?: string }
    const option = { value: image.url, text: image.name || file.name }
    setLocalItems((current) => [option, ...current])
    onChange(option.value)
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger || <button type="button" className="flex h-20 w-full items-center gap-3 rounded-lg border border-border bg-background px-3 text-left transition hover:border-primary">
          {value ? <ShopImage unoptimized width={160} height={160} src={value} alt={selected?.text || "Selected image"} className="h-14 w-14 rounded-md object-cover" /> : <span className="flex h-14 w-14 items-center justify-center rounded-md bg-muted"><ImageIcon className="h-5 w-5 text-muted-foreground" /></span>}
          <span className="min-w-0 flex-1 truncate text-sm">{selected?.text || (value ? "Selected image" : "Choose an image")}</span>
        </button>}
      </DialogTrigger>
      <DialogContent className="flex max-h-[85vh] max-w-4xl flex-col overflow-hidden p-0">
        <DialogHeader className="border-b px-6 py-5 pr-14">
          <DialogTitle>{ta("chooseImage")}</DialogTitle>
          <DialogDescription>{ta("chooseImageDescription")}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-3 px-6 pt-4 sm:flex-row">
          <div className="relative min-w-0 flex-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><input className="h-10 w-full rounded-md border border-border bg-background pl-9 pr-3 text-sm" placeholder={ta("searchImages")} value={query} onChange={(event) => setQuery(event.target.value)} /></div>
          <Button type="button" variant="outline" asChild><label className="cursor-pointer"><Upload />{uploading ? "Uploading..." : "Upload image"}<input type="file" accept="image/*" className="hidden" disabled={uploading} onChange={(event) => { const file = event.target.files?.[0]; if (file) void upload(file); event.currentTarget.value = "" }} /></label></Button>
          {value ? <Button type="button" variant="outline" onClick={() => { onChange(""); setOpen(false) }}><Trash2 />{ta("clear")}</Button> : null}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-6">
          <div className="grid grid-cols-2 gap-3 pt-4 sm:grid-cols-3 md:grid-cols-4">
            {images.map((image) => <button key={image.value} type="button" className={`group relative overflow-hidden rounded-lg border-2 text-left ${value === image.value ? "border-primary" : "border-transparent"}`} onClick={() => { onChange(image.value); setOpen(false) }}><div className="relative aspect-square bg-muted"><ShopImage unoptimized width={160} height={160} src={image.value} alt={image.text} className="h-full w-full object-cover" />{value === image.value ? <span className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-primary text-primary-foreground"><Check className="h-4 w-4" /></span> : null}</div><span className="block truncate px-2 py-2 text-xs">{image.text}</span></button>)}
          </div>
          {images.length === 0 ? <p className="py-12 text-center text-sm text-muted-foreground">{ta("noImagesFound")}</p> : null}
        </div>
      </DialogContent>
    </Dialog>
  )
}
