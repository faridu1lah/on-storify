"use client"

import Image from "next/image"
import Link from "next/link"
import { Ellipsis, ExternalLink, Pencil, Trash2 } from "lucide-react"
import { AdminPagination, useAdminPagination } from "@/components/admin/admin-pagination"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useFormatter, useTranslations } from "next-intl"

type AdminCustomPage = {
  id: string
  slug: string
  title: string
  heroImage: string
  heroDescription: string
  content: string
  isPublished: boolean
  isHomePage: boolean
  createdAt: string
  updatedAt: string
}

type Props = {
  pages: AdminCustomPage[]
  onDeletePage: (pageId: string) => void
}

export function AdminPagesTab({ pages, onDeletePage }: Props) {
  const { currentPage, paginatedItems, pageSize, showPagination, setCurrentPage } = useAdminPagination(pages, 12)
  const ta = useTranslations("admin")
  const format = useFormatter()

  return (
    <div className="-m-4 flex h-[calc(100%+2rem)] flex-col bg-card p-3 sm:-m-6 sm:h-[calc(100%+3rem)] sm:p-4 lg:-m-8 lg:h-[calc(100%+4rem)] lg:p-5">
      <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {paginatedItems.length === 0 ? (
          <p className="rounded-xl border border-border px-4 py-6 text-sm text-muted-foreground">
            {ta("noPagesCreatedYet")}
          </p>
        ) : null}

        {paginatedItems.map((page) => (
          <div key={page.id} className="flex items-center justify-between gap-3 rounded-lg border border-border px-2.5 py-2">
            <div className="flex min-w-0 items-center gap-3">
              <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-md bg-secondary">
                {page.heroImage ? (
                  <Image src={page.heroImage} alt={page.title} fill className="object-cover" sizes="36px" />
                ) : (
                  <div className="flex h-full items-center justify-center text-[11px] text-muted-foreground">
                    {ta("noImage")}
                  </div>
                )}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="truncate text-sm font-medium">{page.title}</p>
                  <span className={`rounded px-2 py-0.5 text-[11px] ${page.isPublished ? "bg-emerald-100 text-emerald-700" : "bg-muted text-muted-foreground"}`}>
                    {page.isPublished ? ta("published") : ta("draft")}
                  </span>
                  {page.isHomePage ? (
                    <span className="rounded bg-primary/10 px-2 py-0.5 text-[11px] text-primary">
                      {ta("homepage")}
                    </span>
                  ) : null}
                </div>
                <p className="truncate text-xs text-muted-foreground">
                  /{page.slug} • {ta("updated")} {format.dateTime(new Date(page.updatedAt), { year: "numeric", month: "numeric", day: "numeric" })}
                </p>
              </div>
            </div>

            <div className="hidden shrink-0 gap-2 sm:flex">
              <Button size="sm" variant="outline" asChild>
                <Link href={`/admin/pages/${page.id}/edit`}>
                  <Pencil className="mr-1 h-3.5 w-3.5" />
                  {ta("edit")}
                </Link>
              </Button>
              <Button size="sm" variant="outline" asChild>
                <Link href={page.isHomePage ? "/" : `/${page.slug}`} target="_blank">
                  <ExternalLink className="mr-1 h-3.5 w-3.5" />
                  {ta("open")}
                </Link>
              </Button>
              <Button size="sm" variant="destructive" onClick={() => onDeletePage(page.id)}>
                <Trash2 className="mr-1 h-3.5 w-3.5" />
                {ta("delete")}
              </Button>
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button className="sm:hidden" size="icon-sm" variant="outline" aria-label={`Actions for ${page.title}`}>
                  <Ellipsis className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem asChild>
                  <Link href={`/admin/pages/${page.id}/edit`}>
                    <Pencil /> {ta("edit")}
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href={page.isHomePage ? "/" : `/${page.slug}`} target="_blank">
                    <ExternalLink /> {ta("open")}
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem variant="destructive" onSelect={() => onDeletePage(page.id)}>
                  <Trash2 /> {ta("delete")}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        ))}
      </div>

      {showPagination ? (
        <AdminPagination currentPage={currentPage} totalItems={pages.length} pageSize={pageSize} onPageChange={setCurrentPage} />
      ) : null}
    </div>
  )
}
