"use client"

import Link from "next/link"
import { Ellipsis, ExternalLink, Pencil, Printer, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"

type Action = {
  label: string
  href?: string
  onSelect?: () => void
  destructive?: boolean
  external?: boolean
}

function ActionIcon({ action }: { action: Action }) {
  if (action.destructive) return <Trash2 />
  if (action.label.toLowerCase().includes("print")) return <Printer />
  if (action.external || action.label === "Open") return <ExternalLink />
  return <Pencil />
}

export function AdminActionsMenu({ label, actions }: { label: string; actions: Action[] }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button className="sm:hidden" size="icon-sm" variant="outline" aria-label={label}>
          <Ellipsis />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {actions.map((action) => action.href ? (
          <DropdownMenuItem key={action.label} asChild>
            <Link href={action.href} target={action.external ? "_blank" : undefined}>
              <ActionIcon action={action} /> {action.label}
            </Link>
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem key={action.label} variant={action.destructive ? "destructive" : "default"} onSelect={action.onSelect}>
            <ActionIcon action={action} /> {action.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
