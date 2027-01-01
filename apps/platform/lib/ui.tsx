import Link from "next/link"
import type { ReactNode } from "react"
import {
  Layers,
  Search,
  ChevronRight,
  LayoutDashboard,
  Store,
  Mail,
  Globe,
  ShieldCheck,
  Database,
  ArrowUpCircle,
  ListChecks,
  Activity,
  Users,
  History,
  Settings,
  LogOut,
  Plus,
} from "lucide-react"
import { statuses } from "./shops"
import { db } from "./db"

const groups = [
  [
    "Beheer",
    [
      ["", "Dashboard", LayoutDashboard],
      ["webshops", "Webshops", Store],
      ["uitnodigingen", "Uitnodigingen", Mail],
      ["domeinen", "Domeinen", Globe],
      ["verificaties", "Verificaties", ShieldCheck],
    ],
  ],
  [
    "Infrastructuur",
    [
      ["databases", "Databases", Database],
      ["migraties", "Migraties", ArrowUpCircle],
      ["taken", "Achtergrondtaken", ListChecks],
      ["systeem", "Systeemstatus", Activity],
    ],
  ],
  [
    "Platform",
    [
      ["gebruikers", "Platformgebruikers", Users],
      ["activiteiten", "Activiteiten", History],
      ["instellingen", "Instellingen", Settings],
    ],
  ],
] as const
function Logo() {
  return (
    <span className="grid size-12 shrink-0 place-items-center rounded-full bg-white text-violet-500 shadow-xs">
      <Layers size={23} />
    </span>
  )
}

export function Brand() {
  return <div className="mb-6 flex items-center justify-center gap-3 text-lg font-semibold"><Logo /> On-Storify</div>
}

export function Sidebar({ page }: { page: string }) {
  return (
    <aside className="mb-4 flex items-center gap-3 lg:sticky lg:top-4 lg:mb-0 lg:h-[calc(100dvh-2rem)] lg:flex-col lg:gap-4 lg:overflow-y-auto">
      <Link href="/" aria-label="On-Storify"><Logo /></Link>
      <nav aria-label="Platform" className="flex min-w-0 gap-1 overflow-auto rounded-full bg-white p-1.5 shadow-xs lg:flex-none lg:flex-col">
        {groups.map(([group, items]) => (
          <div key={group} className="flex gap-0.5 lg:flex-col">
            {items.map(([path, name, Icon]) => (
              <Link
                aria-current={page === path ? "page" : undefined}
                title={name}
                key={path}
                href={"/" + path}
                className="flex h-10 items-center justify-center gap-2 rounded-full px-3 text-zinc-500 transition hover:bg-zinc-100 aria-current:bg-zinc-950 aria-current:text-white lg:size-10 lg:p-0"
              >
                <Icon size={18} />
                <span className="whitespace-nowrap lg:sr-only">{name}</span>
              </Link>
            ))}
          </div>
        ))}
      </nav>
      <form className="lg:mt-auto" method="post" action="/manage">
        <button className="size-11 bg-white p-0 text-zinc-700 shadow-xs hover:bg-zinc-200" title="Uitloggen" aria-label="Uitloggen" name="action" value="logout">
          <LogOut size={18} />
        </button>
      </form>
    </aside>
  )
}

export function Toolbar({ page, email }: { page: string; email: string }) {
  const current = groups.flatMap(([, items]) => [...items]).find(([path]) => path === page)
  return (
    <div className="sticky top-0 z-20 -my-3 flex flex-wrap items-center gap-3 bg-zinc-100 py-3">
      <div className="mr-auto flex items-center gap-2 text-zinc-500">
        <Link href="/" className="font-medium text-zinc-900">On-Storify</Link>
        <ChevronRight size={14} /> {current?.[1]}
      </div>
      <form action="/webshops" role="search" className="relative order-last w-full sm:order-none sm:w-64 xl:w-80">
        <Search className="absolute top-3 left-4 text-zinc-500" size={16} />
        <input type="search" name="q" aria-label="Webshops zoeken" placeholder="Webshops zoeken…" className="h-10 rounded-full border-transparent pl-10" />
      </form>
      <div title={email} className="flex items-center gap-2 rounded-full bg-white p-1 sm:pr-4">
        <span className="grid size-8 place-items-center rounded-full bg-violet-100 font-semibold text-violet-800">{email[0].toUpperCase()}</span>
        <div className="hidden sm:block">
          <strong className="block max-w-40 truncate text-xs">{email}</strong>
          <small>Superadmin</small>
        </div>
      </div>
    </div>
  )
}

export function Header({ title, children, description }: { title: string; children?: ReactNode; description?: string }) {
  return (
    <header className="my-2 flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1>{title}</h1>
        {description && <p className="mt-1 text-zinc-500">{description}</p>}
      </div>
      {children}
    </header>
  )
}
export function Add() {
  return (
    <Link className="button" href="/webshops/nieuw">
      <Plus size={17} />
      Nieuwe webshop
    </Link>
  )
}
const labels: Record<string, string> = {
  ...statuses,
  disabled: "Uitgeschakeld",
  error: "Fout",
  verification_required: "Verificatie nodig",
  dns_required: "DNS nodig",
  ssl_pending: "SSL in behandeling",
  running: "Bezig",
  succeeded: "Voltooid",
  cancelled: "Geannuleerd",
}
export function Badge({ value }: { value: string }) {
  return <span className={"badge " + value}>{labels[value] ?? value}</span>
}
export const date = (v: Date | null) =>
  v
    ? new Intl.DateTimeFormat("nl-NL", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Europe/Amsterdam",
      }).format(v)
    : "—"
export function Table({
  cols,
  rows,
  empty = "Nog geen gegevens",
}: {
  cols: string[]
  rows: ReactNode[][]
  empty?: string
}) {
  return (
    <div className="overflow-x-auto rounded-2xl bg-white px-4 pb-2 pt-3">
      <table className="w-full text-left whitespace-nowrap text-zinc-600">
        <thead>
          <tr>
            {cols.map((c) => (
              <th className="bg-zinc-50 px-4 py-3 text-xs font-medium text-zinc-900 first:rounded-l-xl last:rounded-r-xl" key={c}>{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr className="border-b border-zinc-100 last:border-0 hover:bg-zinc-50" key={i}>
              {row.map((v, j) => (
                <td className="px-4 py-4 first:font-medium first:text-zinc-900" key={j}>{v}</td>
              ))}
            </tr>
          ))}
          {!rows.length && (
            <tr>
              <td className="py-12 text-center text-zinc-500" colSpan={cols.length}>
                {empty}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  )
}
export function Panel({ title, children, href }: { title: string; children: ReactNode; href?: string }) {
  return (
    <section className="panel">
      <div className="flex items-center justify-between gap-3 px-5 pt-5 [&_a]:text-xs [&_a]:text-zinc-500">
        <h2>{title}</h2>
        {href && <Link href={href}>Bekijk alles →</Link>}
      </div>
      {children}
    </section>
  )
}
export async function Actions({ id, limit = 50 }: { id?: string; limit?: number }) {
  const logs = await db().audit_logs.findMany({
    where: { tenant_id: id },
    orderBy: { created_at: "desc" },
    take: limit,
    include: { platform_users: { select: { email: true } } },
  })
  return (
    <Table
      cols={["Actie", "Onderwerp", "Uitvoerder", "Resultaat", "Datum"]}
      rows={logs.map((l) => [
        l.action,
        l.target,
        l.platform_users?.email ?? "Niet aangemeld",
        l.result,
        date(l.created_at),
      ])}
    />
  )
}
