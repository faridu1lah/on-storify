import Link from "next/link"
import { Store, CircleCheck, Globe, CircleAlert } from "lucide-react"
import { db } from "./db"
import { statuses, type Status, version } from "./shops"
import { Actions, Add, Badge, Header, Panel, Table } from "./ui"

const openDomains = {
  status: { notIn: ["active", "disabled"] as ("active" | "disabled")[] },
  tenants: { status: { not: "archived" as const } },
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
    ["Webshops", total, Store, "/webshops"],
    ["Actief", count("active"), CircleCheck, "/webshops?status=active"],
    ["Domeincontroles", domains, Globe, "/verificaties"],
    ["Mislukte installaties", failed, CircleAlert, "/taken"],
  ] as const
  return (
    <>
      <Header title="Dashboard">
        <Add />
      </Header>
      <div className="cards">
        {cards.map(([label, value, Icon, href]) => (
          <Link className="panel metric" key={label} href={href}>
            <span>
              <Icon size={18} />
              {label}
            </span>
            <b>{value}</b>
          </Link>
        ))}
      </div>
      <div className="columns">
        <Panel title="Webshops per status" href="/webshops">
          <div className="bars">
            {Object.entries(statuses).map(([key, label]) => (
              <Link key={key} href={"/webshops?status=" + key}>
                {label}
                <meter min="0" max={total || 1} value={count(key)} aria-label={label} />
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
  const total = await db().tenants.count({ where })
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
      <Header title="Webshops">
        <Add />
      </Header>
      <section className="panel">
        <form className="filters">
          <input name="q" aria-label="Zoeken" placeholder="Naam, e-mail of domein" defaultValue={q} />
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
            <Link key="shop" href={"/webshops/" + s.id}>
              {s.name}
              <small>{s.owner_email}</small>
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
