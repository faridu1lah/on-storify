import { localMailbox } from "./invitations"
import { DomainPanel } from "../../shared/domains"
import { domains as listDomains } from "./domains"
import Link from "next/link"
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
        <Link href="/domeinen">Domeinen beheren →</Link>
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
    if (id)
      return (
        <DomainPanel
          id={id}
          rows={(await listDomains({ id, operation: "list" }, { viewer: true })) || []}
          local={!process.env.PLATFORM_DOMAIN}
        />
      )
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
          <Link key={d.id} href={"/webshops/" + d.tenant_id + "/domeinen"}>
            {d.hostname}
          </Link>,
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
      select: {
        ...tenant,
        provider: true,
        tenant_id: true,
        database_name: true,
        database_role: true,
        schema_version: true,
        status: true,
      },
    })
    const runs = await client.migration_runs.findMany({
      where,
      include: tenant,
      orderBy: { started_at: "desc" },
      take: 50,
    })
    const open = await client.migration_runs.findMany({
      where: { ...where, version, status: { in: ["pending", "running", "failed"] } },
    })
    return (
      <>
        <Panel title={heading}>
          <Table
            cols={["Webshop", "Provider", "Database", "Rol", "Schema", "Doel", "Status", "Migratie"]}
            rows={databases.map((d) => [
              d.tenants.name,
              d.provider,
              d.database_name,
              d.database_role,
              d.schema_version,
              version,
              d.status === "failed" ? "Ongebruikt · controle vereist" : d.status,
              d.status === "active" && d.provider === (process.env.PLATFORM_DOMAIN ? "neon" : "docker")
                ? (() => {
                    const job = open.find((j) => j.tenant_id === d.tenant_id)
                    if (job && job.status !== "failed") return <Badge key={job.id} value={job.status} />
                    return (
                      <form key={d.tenant_id} action="/manage" method="post">
                        <input type="hidden" name="id" value={d.tenant_id} />
                        {job && <input type="hidden" name="run" value={job.id} />}
                        <button name="action" value={job ? "retryMigration" : "migrate"}>
                          {job ? "Hervatten" : d.schema_version === version ? "Controleren" : "Migreren"}
                        </button>
                        {job?.safe_error && <small>{job.safe_error}</small>}
                      </form>
                    )
                  })()
                : "—",
            ])}
          />
        </Panel>
        {page === "migraties" && (
          <Panel title="Laatste uitvoeringen">
            <Table
              cols={["Webshop", "Versie", "Status", "Stap", "Pogingen", "Start", "Einde", "Melding"]}
              rows={runs.map((m) => [
                m.tenants.name,
                m.version,
                m.status,
                m.checkpoint,
                m.attempts,
                date(m.started_at),
                m.finished_at ? date(m.finished_at) : "—",
                m.safe_error ?? "—",
              ])}
            />
          </Panel>
        )}
      </>
    )
  }
  const jobs = await client.provisioning_jobs.findMany({
    where,
    include: { ...tenant, provisioning_steps: { orderBy: { started_at: "asc" } } },
    orderBy: { created_at: "desc" },
  })
  if (page === "taken") {
    const [{ heartbeat, stalled, behind }] = await client.$queryRaw<
      { heartbeat: Date | null; stalled: boolean; behind: number }[]
    >`
      SELECT max(updated_at) AS heartbeat, max(updated_at) < now() - interval '5 minutes' AS stalled,
        (SELECT count(*)::int FROM maintenance_jobs
         WHERE status IN ('running','pending') AND due_at < now() - interval '10 minutes'
         AND (${id ?? null}::uuid IS NULL OR tenant_id=${id ?? null}::uuid)) AS behind
      FROM platform_settings WHERE key='worker:maintenance'`
    return (
      <>
        <Panel title="Onderhoudsworker">
          <div className="px-5 pt-1 pb-5">
            {!heartbeat ? (
              <p>Wacht op de eerste onderhoudsronde.</p>
            ) : (
              <p>Laatste voltooide ronde · {date(heartbeat)}</p>
            )}
            {stalled && <p role="alert">Al vijf minuten geen voltooide ronde. Controleer de workerlogs.</p>}
            {behind > 0 && <p role="alert">Meer dan tien minuten achterstand bij {behind} onderhoudstaken.</p>}
          </div>
        </Panel>
        {!id && (
          <Panel title="Installaties">
            <Table
              cols={["Webshop", "Status", "Voorbeelden", "Uitnodiging", "Aangevraagd", "Melding"]}
              rows={jobs.map((j) => [
                <Link key={j.id} href={"/webshops/" + j.tenant_id}>
                  {j.tenants.name}
                </Link>,
                <Badge key="state" value={j.status} />,
                j.sample_products ? "Ja" : "Nee",
                j.send_invitation ? "Ja" : "Nee",
                date(j.created_at),
                j.safe_error || "—",
              ])}
            />
          </Panel>
        )}
        <Panel title="Onderhoud">
          <Table
            cols={[
              "Webshop",
              "Taak",
              "Status",
              "Pogingen",
              "Gepland",
              "Volgende poging",
              "Einde",
              "Melding",
              "Actie",
            ]}
            rows={(
              await client.maintenance_jobs.findMany({
                where,
                include: tenant,
                orderBy: { slot: "desc" },
                take: 50,
              })
            ).map((j) => [
              j.tenants?.name ?? "Platform",
              j.kind,
              j.status,
              j.attempts,
              date(j.slot),
              j.status === "pending" ? date(j.due_at) : "—",
              date(j.finished_at),
              j.safe_error ?? "—",
              j.status === "failed" ? (
                <form key={j.id} action="/manage" method="post">
                  <input type="hidden" name="job" value={j.id} />
                  <button name="action" value="retryMaintenance">
                    Hervatten
                  </button>
                </form>
              ) : (
                "—"
              ),
            ])}
          />
        </Panel>
        <Panel title="Installatiestappen">
          <Table
            cols={["Webshop", "Stap", "Status", "Pogingen", "Start", "Einde", "Melding"]}
            rows={jobs.flatMap((j) =>
              j.provisioning_steps.map((s) => [
                j.tenants.name,
                s.step,
                <Badge key="state" value={s.status} />,
                s.attempts,
                date(s.started_at),
                date(s.finished_at),
                s.safe_error || "—",
              ]),
            )}
            empty="Nog geen stappen uitgevoerd"
          />
        </Panel>
        {jobs.some((j) => j.status === "failed") && (
          <p role="alert">
            Controleer de mislukte stap en de gereserveerde database en rol onder Databases voordat je de
            installatie hervat. Er wordt niets automatisch gewist.
          </p>
        )}
      </>
    )
  }
  const invitations = await client.tenant_invitations.findMany({
    where,
    include: tenant,
    orderBy: { created_at: "desc" },
  })
  const eligible = await client.tenants.findMany({
    where: {
      id,
      status: "setup",
      tenant_invitations: { none: { used_at: { not: null } } },
      provisioning_jobs: { none: { status: "running" } },
    },
    select: { id: true, name: true, owner_email: true },
  })
  return (
    <>
      <Panel title="Eigenaar uitnodigen">
        <div className="pad stack">
          {localMailbox() && (
            <p>Kies Testmail openen bij een openstaande uitnodiging. De link vervalt na 24 uur.</p>
          )}
          {eligible.length === 0 && <p>Geen webshops die op activatie wachten.</p>}
          {eligible.map((shop) => (
            <form key={shop.id} action="/manage" method="post" className="row">
              <input type="hidden" name="id" value={shop.id} />
              <span>
                {shop.name} · {shop.owner_email}
              </span>
              <button name="action" value="invite">
                {invitations.some((i) => i.tenant_id === shop.id) ? "Opnieuw versturen" : "Uitnodigen"}
              </button>
            </form>
          ))}
        </div>
      </Panel>
      <Panel title="Automatische uitnodigingen">
        <Table
          cols={["Webshop", "Aanvraag"]}
          rows={jobs
            .filter(
              (j) =>
                j.send_invitation &&
                j.status !== "cancelled" &&
                !invitations.some((i) => i.tenant_id === j.tenant_id),
            )
            .map((j) => [
              j.tenants.name,
              j.status === "succeeded" ? "Wacht op verzending" : "Wacht op installatie",
            ])}
        />
      </Panel>
      <Panel title="Uitnodigingen">
        <Table
          cols={["Webshop", "E-mail", "Status", "Vervalt"]}
          rows={invitations.map((i) => [
            i.tenants.name,
            i.email,
            i.revoked_at ? (
              "Ingetrokken"
            ) : i.used_at ? (
              "Gebruikt"
            ) : i.expires_at < new Date() ? (
              "Verlopen"
            ) : localMailbox() ? (
              <a key={i.id} target="_blank" rel="noreferrer" href={process.env.LOCAL_SANDBOX === "1" ? "http://127.0.0.1:18025/" : "/local-mail/" + i.id}>
                Testmail openen ↗
              </a>
            ) : (
              "Open"
            ),
            date(i.expires_at),
          ])}
        />
      </Panel>
    </>
  )
}
