import { MobileControl } from "./mobile-controls"
import Image from "next/image"
import Link from "next/link"
import type { ReactNode } from "react"
import {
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
      ["shops", "Webshops", Store],
      ["invitations", "Uitnodigingen", Mail],
      ["domains", "Domeinen", Globe],
      ["verifications", "Verificaties", ShieldCheck],
    ],
  ],
  [
    "Infrastructuur",
    [
      ["databases", "Databases", Database],
      ["migrations", "Migraties", ArrowUpCircle],
      ["jobs", "Achtergrondtaken", ListChecks],
      ["system", "Systeemstatus", Activity],
    ],
  ],
  [
    "Platform",
    [
      ["users", "Platformgebruikers", Users],
      ["activity", "Activiteiten", History],
      ["settings", "Instellingen", Settings],
    ],
  ],
] as const
function Logo() {
  return (
    <span className="grid size-12 shrink-0 place-items-center rounded-full bg-white shadow-xs">
      <Image unoptimized src="/on-storify.png" alt="" width={38} height={34} priority />
    </span>
  )
}

export function Brand() {
  return <div className="mb-6 flex items-center justify-center gap-3 text-lg font-semibold"><Logo /> On-Storify</div>
}

function Navigation({ page }: { page: string }) {
  return (
    <nav aria-label="Platform" className="flex flex-col gap-1 xl:flex-none xl:rounded-full xl:bg-white xl:p-1.5 xl:shadow-xs">
      {groups.map(([group, items]) => (
        <div key={group} className="flex flex-col gap-0.5">
          {items.map(([path, name, Icon]) => (
            <Link
              aria-current={page === path ? "page" : undefined}
              title={name}
              key={path}
              href={"/" + path}
              className="flex h-11 items-center gap-3 rounded-xl xl:justify-center xl:rounded-full px-3 text-zinc-500 transition hover:bg-zinc-100 aria-[current=page]:bg-black aria-[current=page]:text-white aria-[current=page]:hover:bg-black xl:size-10 xl:p-0"
            >
              <Icon size={18} />
              <span className="whitespace-nowrap xl:sr-only">{name}</span>
            </Link>
          ))}
        </div>
      ))}
    </nav>
  )
}

export function Sidebar({ page }: { page: string }) {
  return (
    <aside className="sticky top-4 hidden h-[calc(100dvh-2rem)] flex-col items-center gap-4 overflow-y-auto xl:flex">
      <Link href="/" aria-label="On-Storify"><Logo /></Link>
      <Navigation page={page} />
      <form className="mt-auto" method="post" action="/manage">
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
      <div className="flex w-full items-center gap-2 xl:hidden">
        <Link href="/" aria-label="On-Storify" className="mr-auto shrink-0"><Logo /></Link>
        <form action="/shops" role="search" className="relative w-11 min-w-0 max-w-96 transition-[width] duration-200 focus-within:w-full motion-reduce:transition-none">
          <input
            type="search"
            name="q"
            aria-label="Webshops zoeken"
            placeholder="Webshops zoeken…"
            className="h-11 appearance-none rounded-full border-transparent pr-11 pl-0 text-base text-transparent shadow-xs placeholder:text-transparent focus:pl-3 focus:text-zinc-900 focus:placeholder:text-zinc-500 [&:not(:focus)::-webkit-search-cancel-button]:hidden"
          />
          <Search size={20} className="pointer-events-none absolute top-3 right-3" />
        </form>
        <MobileControl label="Account">
          <strong className="break-all">{email}</strong>
          <small>Superadmin</small>
          <form className="mt-4" method="post" action="/manage">
            <button name="action" value="logout"><LogOut size={17} /> Uitloggen</button>
          </form>
        </MobileControl>
        <MobileControl label="Menu"><Navigation page={page} /></MobileControl>
      </div>
      <div className="mr-auto hidden items-center gap-2 text-zinc-500 xl:flex">
        <Link href="/" className="font-medium text-zinc-900">On-Storify</Link>
        <ChevronRight size={14} /> {current?.[1]}
      </div>
      <form action="/shops" role="search" className="relative hidden w-80 xl:block">
        <Search className="absolute top-3 left-4 text-zinc-500" size={16} />
        <input type="search" name="q" aria-label="Webshops zoeken" placeholder="Webshops zoeken…" className="h-10 rounded-full border-transparent pl-10" />
      </form>
      <div title={email} className="hidden items-center gap-2 rounded-full bg-white p-1 pr-4 xl:flex">
        <span className="grid size-8 place-items-center rounded-full bg-primary/15 font-semibold text-primary-ink">{email[0].toUpperCase()}</span>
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
    <Link className="button" href="/shops/new">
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
