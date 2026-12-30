import { notFound } from "next/navigation"
import { Actions, Badge, Table, Panel, date } from "./ui"
import { db } from "./db"
import { domain, version } from "./shops"

const titles: Record<string, string> = {
  uitnodigingen: "Uitnodigingen",
  domeinen: "Domeinen",
  verificaties: "Openstaande verificaties",
  databases: "Databases",
  migraties: "Migraties",
  taken: "Achtergrondtaken",
  systeem: "Systeemstatus",
  gebruikers: "Platformgebruikers",
  activiteiten: "Activiteiten",
  instellingen: "Instellingen",
}
export function title(page: string) {
  if (!Object.hasOwn(titles, page)) notFound()
  return titles[page]
}
export async function Resources({ page, id }: { page: string; id?: string }) {
  const tenant = { tenants: { select: { name: true } } }
  const where = { tenant_id: id }
  const client = db()
  const heading = title(page)
  if (page === "activiteiten") return <Actions />
  if (page === "instellingen")
    return (
      <section className="panel pad">
        <h2>{domain}</h2>
        <p>Sessies verlopen na acht uur. Intrekken meldt je op alle apparaten af.</p>
        <form method="post" action="/manage">
          <button name="action" value="revoke">
            Alle eigen sessies intrekken
          </button>
        </form>
      </section>
    )
  if (page === "systeem")
    return (
      <Panel title="Platformdatabase">
        <p className="pad">
          Verbonden · {await client.tenants.count()} webshops · Node {process.version}
        </p>
      </Panel>
    )
  if (page === "gebruikers") {
    const users = await client.platform_users.findMany({
      select: { email: true, role: true, disabled_at: true },
    })
    return (
      <Table
        cols={["E-mail", "Rol", "Toegang"]}
        rows={users.map((u) => [u.email, u.role, u.disabled_at ? "Uitgeschakeld" : "Actief"])}
      />
    )
  }
  if (page === "domeinen" || page === "verificaties") {
    const domains = await client.tenant_domains.findMany({
      where:
        page === "domeinen"
          ? where
          : { ...where, status: { notIn: ["active", "disabled"] }, tenants: { status: { not: "archived" } } },
      include: tenant,
      orderBy: { hostname: "asc" },
    })
    return (
      <Table
        cols={["Webshop", "Domein", "Type", "Status", "Geverifieerd"]}
        rows={domains.map((d) => [
          d.tenants.name,
          d.hostname,
          d.type,
          <Badge key={d.id} value={d.status} />,
          date(d.verified_at),
        ])}
      />
    )
  }
  if (page === "databases" || page === "migraties") {
    const databases = await client.tenant_databases.findMany({
      where,
      select: { ...tenant, provider: true, database_name: true, schema_version: true, status: true },
    })
    return (
      <>
        <Panel title={heading}>
          <Table
            cols={["Webshop", "Provider", "Database", "Schema", "Doel", "Status"]}
            rows={databases.map((d) => [
              d.tenants.name,
              d.provider,
              d.database_name,
              d.schema_version,
              version,
              d.status,
            ])}
          />
        </Panel>
        {page === "migraties" && (
          <Panel title="Laatste uitvoeringen">
            <Table
              cols={["Webshop", "Versie", "Status", "Start"]}
              rows={(
                await client.migration_runs.findMany({
                  include: tenant,
                  orderBy: { started_at: "desc" },
                  take: 50,
                })
              ).map((m) => [m.tenants.name, m.version, m.status, date(m.started_at)])}
            />
          </Panel>
        )}
      </>
    )
  }
  const jobs = await client.provisioning_jobs.findMany({
    where,
    include: tenant,
    orderBy: { created_at: "desc" },
  })
  if (page === "taken")
    return (
      <Table
        cols={["Webshop", "Installatie", "Voorbeeldproducten", "Uitnodiging", "Aangevraagd"]}
        rows={jobs.map((j) => [
          j.tenants.name,
          j.status,
          j.sample_products ? "Ja" : "Nee",
          j.send_invitation ? "Ja" : "Nee",
          date(j.created_at),
        ])}
      />
    )
  const invitations = await client.tenant_invitations.findMany({ where, include: tenant })
  return (
    <>
      <Panel title="Na installatie">
        <Table
          cols={["Webshop", "Aanvraag"]}
          rows={jobs
            .filter((j) => j.send_invitation && j.status === "pending")
            .map((j) => [j.tenants.name, "In wachtrij"])}
        />
      </Panel>
      <Panel title="Uitnodigingen">
        <Table
          cols={["Webshop", "E-mail", "Status", "Vervalt"]}
          rows={invitations.map((i) => [
            i.tenants.name,
            i.email,
            i.revoked_at
              ? "Ingetrokken"
              : i.used_at
                ? "Gebruikt"
                : i.expires_at < new Date()
                  ? "Verlopen"
                  : "Open",
            date(i.expires_at),
          ])}
        />
      </Panel>
    </>
  )
}
