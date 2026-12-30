"use client"

import Image from "next/image"
import { useEffect, useRef, useState } from "react"
import { Pencil, Trash2 } from "lucide-react"
import { AdminPagination, useAdminPagination } from "@/components/admin/admin-pagination"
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

type Props = {
  mediaMessage: string
  mediaLoading: boolean
  mediaImages: AdminUploadedImage[]
  onOpenUploadDialog: () => void
  onOpenEditDialog: (image: AdminUploadedImage) => void
  onDeleteImage: (imageId: string) => void
}

export function AdminMediaTab({ mediaMessage, mediaLoading, mediaImages, onOpenUploadDialog, onOpenEditDialog, onDeleteImage }: Props) {
  const [fullCapacity, setFullCapacity] = useState(12)
  const [pagedCapacity, setPagedCapacity] = useState(12)
  const gridRef = useRef<HTMLDivElement>(null)
  const paginationRef = useRef<HTMLDivElement>(null)
  const needsPagination = mediaImages.length > fullCapacity
  const pageSize = needsPagination ? pagedCapacity : fullCapacity
  const { currentPage, paginatedItems, setCurrentPage } = useAdminPagination(mediaImages, pageSize, { adaptive: false })
  const ta = useTranslations("admin")
  useEffect(() => { const handler = () => onOpenUploadDialog(); window.addEventListener("admin:create", handler); return () => window.removeEventListener("admin:create", handler) }, [onOpenUploadDialog])
  useEffect(() => {
    const grid = gridRef.current
    if (!grid) return

    const measure = () => {
      const card = grid.firstElementChild as HTMLElement | null
      if (!card) return
      const columns = getComputedStyle(grid).gridTemplateColumns.split(" ").filter(Boolean).length || 1
      const gap = 8
      const availableHeight = grid.clientHeight + (paginationRef.current?.offsetHeight ?? 0)
      const cardHeight = card.getBoundingClientRect().height
      const rowsWithoutFooter = Math.max(1, Math.ceil((availableHeight + gap) / (cardHeight + gap)))
      const rowsWithFooter = Math.max(1, Math.ceil((availableHeight - 44 + gap) / (cardHeight + gap)))
      setFullCapacity(columns * rowsWithoutFooter)
      setPagedCapacity(columns * rowsWithFooter)
    }

    const observer = new ResizeObserver(measure)
    observer.observe(grid)
    measure()
    return () => observer.disconnect()
  }, [mediaImages.length])

  return (
    <div className="-m-4 flex h-[calc(100%+2rem)] flex-col bg-card p-3 sm:-m-6 sm:h-[calc(100%+3rem)] sm:p-4 lg:-m-8 lg:h-[calc(100%+4rem)] lg:p-5">
      {mediaMessage ? <p className="mb-3 text-xs text-muted-foreground">{mediaMessage}</p> : null}
      {mediaLoading ? <p className="text-sm text-muted-foreground">{ta("loadingImages")}</p> : null}

      {!mediaLoading && mediaImages.length === 0 ? <p className="text-sm text-muted-foreground">{ta("noUploadedImagesYet")}</p> : null}

      {!mediaLoading && mediaImages.length > 0 ? (
        <>
          <div ref={gridRef} className="grid min-h-0 flex-1 auto-rows-max grid-cols-2 content-start items-start gap-2 overflow-y-auto [scrollbar-width:none] md:grid-cols-4 xl:grid-cols-5 [&::-webkit-scrollbar]:hidden">
            {paginatedItems.map((image) => (
              <div key={image.id} className="space-y-1.5 overflow-hidden rounded-lg border border-border pb-1.5">
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-secondary">
                  <Image src={image.url} alt={image.name || "Image"} fill className="object-cover" sizes="(max-width: 1280px) 40vw, 220px" />
                </div>
                <div className="px-2">
                  <p className="truncate text-sm font-medium">{image.name || "Image"}</p>
                  <p className="text-xs text-muted-foreground">
                    {image.width}x{image.height}
                  </p>
                </div>
                <div className="flex justify-end gap-1 px-2">
                  <Button size="icon-sm" className="h-7 w-7" variant="outline" title={ta("edit")} aria-label={ta("edit")} onClick={() => onOpenEditDialog(image)}>
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  <Button size="icon-sm" className="h-7 w-7" variant="destructive" title={ta("delete")} aria-label={ta("delete")} onClick={() => onDeleteImage(image.id)}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
          {needsPagination ? (
            <div ref={paginationRef}>
              <AdminPagination currentPage={currentPage} totalItems={mediaImages.length} pageSize={pageSize} onPageChange={setCurrentPage} />
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  )
}
