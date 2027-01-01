import Link from "next/link"
import { ArrowUpRight, Search, Store, CircleCheck, Globe, CircleAlert } from "lucide-react"
import { db } from "./db"
import { statuses, type Status, version } from "./shops"
import { Actions, Add, Badge, Header, Panel, Table } from "./ui"

const openDomains = {
  status: { notIn: ["active", "disabled"] as ("active" | "disabled")[] },
  tenants: { status: { not: "archived" as const } },
}
function Metrics({ cards }: { cards: readonly (readonly [string, number, typeof Store, string, string])[] }) {
  return (
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {cards.map(([label, value, Icon, href, tone]) => (
          <Link className="panel group flex flex-col p-4 transition hover:shadow-md sm:p-5" key={label} href={href}>
            <div className="mb-5 flex items-center justify-between">
              <span className={`grid size-9 place-items-center rounded-full ${tone}`}><Icon size={18} /></span>
              <ArrowUpRight size={16} className="text-zinc-400 group-hover:text-zinc-950" />
            </div>
            <span className="text-zinc-500">{label}</span>
            <b className="mt-auto text-3xl font-semibold tracking-tight tabular-nums">{value}</b>
          </Link>
        ))}
      </div>
  )
}

export async function Dashboard() {
  const client = db()
  const [counts, domains, failed, updates] = await Promise.all([
    client.tenants.groupBy({ by: ["status"], _count: true }),
    client.tenant_domains.count({ where: openDomains }),
    client.provisioning_jobs.count({ where: { status: "failed" } }),
    client.tenant_databases.count({
      where: { status: "active", schema_version: { lt: version }, tenants: { status: { not: "archived" } } },
    }),
  ])
  const total = counts.reduce((sum, c) => sum + c._count, 0)
  const count = (key: string) => counts.find((c) => c.status === key)?._count ?? 0
  const cards = [
    ["Webshops", total, Store, "/webshops", "bg-violet-50 text-violet-700"],
    ["Actief", count("active"), CircleCheck, "/webshops?status=active", "bg-emerald-50 text-emerald-700"],
    ["Domeincontroles", domains, Globe, "/verificaties", "bg-sky-50 text-sky-700"],
    ["Mislukte installaties", failed, CircleAlert, "/taken", "bg-rose-50 text-rose-700"],
  ] as const
  return (
    <>
      <Header title="Dashboard" description="Webshops, domeinen en recente platformactiviteit.">
        <Add />
      </Header>
      <Metrics cards={cards} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Webshops per status" href="/webshops">
          <div className="grid gap-3 p-5">
            {Object.entries(statuses).map(([key, label]) => (
              <Link className="grid grid-cols-[7rem_1fr_2rem] items-center gap-3" key={key} href={"/webshops?status=" + key}>
                {label}
                <span className="h-1.5 overflow-hidden rounded-full bg-zinc-100">
                  <span className="block h-full rounded-full bg-violet-400" style={{ width: (100 * count(key)) / (total || 1) + "%" }} />
                </span>
                <strong>{count(key)}</strong>
              </Link>
            ))}
          </div>
        </Panel>
        <Panel title="Databasebeheer">
          <div className="pad">
            <span className="eyebrow">Schemaversie {version}</span>
            <h2>
              {updates} {updates === 1 ? "database heeft" : "databases hebben"} een update nodig
            </h2>
            <p>Controleer de schemaversie en de laatste migratie per webshop.</p>
            <Link className="button secondary" href="/migraties">
              Bekijk migraties →
            </Link>
          </div>
        </Panel>
      </div>
      <Panel title="Recente activiteiten" href="/activiteiten">
        <Actions limit={6} />
      </Panel>
    </>
  )
}

export async function Shops({ filters }: { filters: Record<string, string> }) {
  const q = (filters.q ?? "").trim().slice(0, 120)
  const status = Object.hasOwn(statuses, filters.status) ? (filters.status as Status) : undefined
  const sort = filters.sort
  const contains = { contains: q, mode: "insensitive" as const }
  const where = {
    status,
    ...(q
      ? {
          OR: [
            { name: contains },
            { slug: contains },
            { owner_email: contains },
            { tenant_domains: { some: { hostname: contains } } },
          ],
        }
      : {}),
  }
  const [total, counts] = await Promise.all([
    db().tenants.count({ where }),
    db().tenants.groupBy({ by: ["status"], _count: true }),
  ])
  const count = (status: Status) => counts.find((row) => row.status === status)?._count ?? 0
  const pages = Math.max(1, Math.ceil(total / 10))
  const page = Math.min(pages, Math.max(1, parseInt(filters.page) || 1))
  const shops = await db().tenants.findMany({
    where,
    skip: (page - 1) * 10,
    take: 10,
    orderBy: [
      sort === "name"
        ? { name: "asc" }
        : sort === "old"
          ? { created_at: "asc" }
          : sort === "status"
            ? { status: "asc" }
            : { created_at: "desc" },
      { id: "asc" },
    ],
    select: {
      id: true,
      name: true,
      owner_email: true,
      status: true,
      tenant_domains: { orderBy: { is_primary: "desc" }, select: { hostname: true, type: true } },
      tenant_databases: { where: { status: "active" }, select: { schema_version: true } },
    },
  })
  const href = (n: number) =>
    "/webshops?" + new URLSearchParams({ q, status: status ?? "", sort: sort ?? "", page: String(n) })
  return (
    <>
      <Header title="Webshops" description="Beheer winkels, domeinen en installatiestatus.">
        <Add />
      </Header>
      <Metrics cards={[
        ["Alle webshops", counts.reduce((sum, row) => sum + row._count, 0), Store, "/webshops", "bg-violet-50 text-violet-700"],
        ["Actief", count("active"), CircleCheck, "/webshops?status=active", "bg-emerald-50 text-emerald-700"],
        ["Inrichting", count("setup"), Globe, "/webshops?status=setup", "bg-sky-50 text-sky-700"],
        ["Geblokkeerd", count("suspended"), CircleAlert, "/webshops?status=suspended", "bg-rose-50 text-rose-700"],
      ]} />
      <section className="panel">
        <form className="flex flex-wrap items-center gap-3 px-5 pt-5 pb-2 sm:[&_select]:w-auto">
          <div className="w-full sm:mr-4 sm:w-auto">
            <h2>Webshops</h2>
            <small>{shops.length} van {total} getoond</small>
          </div>
          <div className="relative min-w-44 flex-1">
            <Search size={16} className="absolute top-3 left-3 text-zinc-500" />
            <input className="rounded-full pl-9" name="q" aria-label="Zoeken" placeholder="Naam, e-mail of domein" defaultValue={q} />
          </div>
          <select name="status" aria-label="Status" defaultValue={status}>
            <option value="">Alle statussen</option>
            {Object.entries(statuses).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <select name="sort" aria-label="Sortering" defaultValue={sort}>
            <option value="recent">Nieuwste eerst</option>
            <option value="old">Oudste eerst</option>
            <option value="name">Naam A–Z</option>
            <option value="status">Status</option>
          </select>
          <button>Filteren</button>
          <Link href="/webshops">Wissen</Link>
        </form>
        <Table
          cols={["Webshop", "Domein", "Schema", "Status", "Details"]}
          empty="Geen webshops gevonden"
          rows={shops.map((s) => [
            <Link className="flex items-center gap-3" key="shop" href={"/webshops/" + s.id}>
              <span className="grid size-8 place-items-center rounded-full bg-violet-50 text-violet-700">{s.name.slice(0, 1).toUpperCase()}</span>
              <span>{s.name}<small>{s.owner_email}</small></span>
            </Link>,
            s.tenant_domains[0]?.hostname ?? "—",
            s.tenant_databases[0]?.schema_version ?? "—",
            <Badge key="state" value={s.status} />,
            <Link key="go" href={"/webshops/" + s.id}>
              Open →
            </Link>,
          ])}
        />
        <footer>
          <span>
            {total} resultaten · pagina {page} van {pages}
          </span>
          {page > 1 && <Link href={href(page - 1)}>Vorige</Link>}
          {page < pages && <Link href={href(page + 1)}>Volgende</Link>}
        </footer>
      </section>
    </>
  )
}
