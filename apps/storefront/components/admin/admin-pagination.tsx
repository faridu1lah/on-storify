"use client"

import { useEffect, useMemo, useState } from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { Button } from "@/components/ui/button"

type AdminPaginationProps = {
  currentPage: number
  totalItems: number
  pageSize: number
  onPageChange: (page: number) => void
  className?: string
}

export function useAdminPagination<T>(items: T[], requestedPageSize: number, options?: { adaptive?: boolean; rowHeight?: number }) {
  const [currentPage, setCurrentPage] = useState(1)
  const [screenCapacity, setScreenCapacity] = useState(requestedPageSize)
  const [screenCapacityWithFooter, setScreenCapacityWithFooter] = useState(requestedPageSize)
  const adaptive = options?.adaptive ?? true
  const rowHeight = options?.rowHeight ?? 62
  const showPagination = adaptive ? items.length > screenCapacity : items.length > requestedPageSize
  const pageSize = adaptive
    ? (showPagination ? screenCapacityWithFooter : screenCapacity)
    : requestedPageSize
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize))

  useEffect(() => {
    if (!adaptive) return
    const measure = () => {
      const available = window.innerHeight - 64 - 40
      setScreenCapacity(Math.max(1, Math.floor(available / rowHeight)))
      setScreenCapacityWithFooter(Math.max(1, Math.floor((available - 44) / rowHeight)))
    }
    measure()
    window.addEventListener("resize", measure)
    return () => window.removeEventListener("resize", measure)
  }, [adaptive, rowHeight])

  if (currentPage > totalPages) setCurrentPage(totalPages)

  const paginatedItems = useMemo(() => {
    const start = (currentPage - 1) * pageSize
    return items.slice(start, start + pageSize)
  }, [currentPage, items, pageSize])

  return {
    currentPage,
    totalPages,
    paginatedItems,
    pageSize,
    showPagination,
    setCurrentPage,
  }
}

export function AdminPagination({
  currentPage,
  totalItems,
  pageSize,
  onPageChange,
  className,
}: AdminPaginationProps) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize))
  const start = totalItems === 0 ? 0 : (currentPage - 1) * pageSize + 1
  const end = Math.min(currentPage * pageSize, totalItems)
  const pages: number[] = []

  for (let page = 1; page <= totalPages; page += 1) {
    if (page === 1 || page === totalPages || Math.abs(page - currentPage) <= 1) {
      pages.push(page)
    }
  }

  const compactPages = pages.filter((page, index) => page !== pages[index - 1])

  return (
    <div className={`mt-1 flex shrink-0 flex-col gap-1.5 border-t border-border pt-2 sm:flex-row sm:items-center sm:justify-between ${className ?? ""}`.trim()}>
      <p className="text-xs text-muted-foreground">
        Showing {start}-{end} of {totalItems}
      </p>
      <div className="flex max-w-full items-center gap-1 overflow-x-auto">
        <Button
          type="button"
          size="sm"
          className="h-8 px-2.5"
          variant="outline"
          onClick={() => onPageChange(Math.max(1, currentPage - 1))}
          disabled={currentPage <= 1}
        >
          <ChevronLeft className="h-4 w-4" />
          Prev
        </Button>
        {compactPages.map((page, index) => {
          const previous = compactPages[index - 1]
          const showGap = previous && page - previous > 1

          return (
            <div key={page} className="flex items-center gap-1">
              {showGap ? <span className="px-1 text-sm text-muted-foreground">...</span> : null}
              <Button
                type="button"
                size="sm"
                className="h-8 min-w-8 px-2"
                variant={page === currentPage ? "default" : "outline"}
                onClick={() => onPageChange(page)}
              >
                {page}
              </Button>
            </div>
          )
        })}
        <Button
          type="button"
          size="sm"
          className="h-8 px-2.5"
          variant="outline"
          onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
          disabled={currentPage >= totalPages}
        >
          Next
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  )
}
