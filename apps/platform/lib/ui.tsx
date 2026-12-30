import Link from "next/link"
import type { ReactNode } from "react"
import {
  Layers,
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
export function Brand() {
  return (
    <div className="brand">
      <Layers size={26} /> On-Storify
    </div>
  )
}
export function Sidebar({ page, email }: { page: string; email: string }) {
  return (
    <aside>
      <Brand />
      <nav>
        {groups.map(([group, items]) => (
          <div key={group}>
            <small>{group}</small>
            {items.map(([path, name, Icon]) => (
              <Link aria-current={page === path ? "page" : undefined} key={path} href={"/" + path}>
                <Icon size={17} />
                {name}
              </Link>
            ))}
          </div>
        ))}
      </nav>
      <div className="identity">
        <div>
          <strong>Superadmin</strong>
          <small>{email}</small>
        </div>
        <form method="post" action="/manage">
          <button className="icon" title="Uitloggen" aria-label="Uitloggen" name="action" value="logout">
            <LogOut size={18} />
          </button>
        </form>
      </div>
    </aside>
  )
}
export function Header({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header>
      <div>
        <span className="eyebrow">Platformbeheer</span>
        <h1>{title}</h1>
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
    <div className="scroll">
      <table>
        <thead>
          <tr>
            {cols.map((c) => (
              <th key={c}>{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((v, j) => (
                <td key={j}>{v}</td>
              ))}
            </tr>
          ))}
          {!rows.length && (
            <tr>
              <td className="empty" colSpan={cols.length}>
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
      <div className="panelTitle">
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
