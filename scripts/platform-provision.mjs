import { deploy } from "./prisma-deploy.mjs"
import { createHash, randomBytes } from "node:crypto"
import { mkdirSync, readFileSync, readdirSync, lstatSync, writeFileSync } from "node:fs"
import { parseEnv } from "node:util"
import pg from "pg"

const roles = ["platform_app", "platform_reader"]
const variables = ["PLATFORM_DATABASE_URL", "PLATFORM_DATABASE_READ_URL"]
const tables = [
  "platform_users",
  "platform_sessions",
  "tenant_domains",
  "tenant_databases",
  "tenant_features",
  "tenant_invitations",
  "provisioning_jobs",
  "provisioning_steps",
  "migration_runs",
  "maintenance_jobs",
  "platform_settings",
  "platform_login_limits",
]
const migrations = "database/platform/migrations"
export class SetupError extends Error {}
function guard(condition, message) {
  if (!condition) throw new SetupError(message)
}
export function neonTarget(raw) {
  const url = new URL(raw)
  guard(
    ["postgres:", "postgresql:"].includes(url.protocol) &&
      url.username &&
      url.password &&
      !url.hash &&
      (!url.port || url.port === "5432"),
    "Verwacht een directe PostgreSQL-URL met beheerdersrol en wachtwoord.",
  )
  const host = url.hostname
  guard(
    /^ep-[a-z0-9-]+(?:\.[a-z0-9-]+)+\.neon\.tech$/.test(host) &&
      !host.includes("-pooler.") &&
      !host.startsWith("ep-nameless-heart-aslph7ij."),
    "Gebruik de directe host van een apart Neon-platformproject.",
  )
  guard(
    /^\/[a-zA-Z0-9_-]+$/.test(url.pathname) &&
      !["/postgres", "/template0", "/template1"].includes(url.pathname) &&
      !/nangarwear/i.test(url.pathname),
    "Ongeldige platformdatabase.",
  )
  guard(
    [...url.searchParams.keys()].every((k) => ["sslmode", "channel_binding"].includes(k)),
    "Verwijder extra URL-opties. Alleen sslmode en channel_binding zijn toegestaan.",
  )
  url.searchParams.set("sslmode", "verify-full")
  return url
}
export function targetName(url) {
  return url.hostname + url.pathname
}

async function connection(url) {
  const client = new pg.Client({
    connectionString: url.href,
    connectionTimeoutMillis: 15000,
    query_timeout: 30000,
  })
  await client.connect()
  return client
}
export async function inspect(db, url, requireCurrent = false) {
  const {
    rows: [row],
  } = await db.query(`SELECT current_database() AS name,current_user AS owner,
 pg_get_userbyid(datdba)=current_user AS owns, current_setting('server_version_num')::int AS version,
 to_regclass('public._prisma_migrations') IS NOT NULL AS history
 FROM pg_database WHERE datname=current_database()`)
  guard(
    row.name === url.pathname.slice(1) &&
      row.owner === decodeURIComponent(url.username) &&
      row.owns &&
      row.version >= 150000,
    "Controleer databasenaam, eigenaar en PostgreSQL-versie.",
  )
  const objects = await db.query(
    "SELECT relname FROM pg_class WHERE relnamespace='public'::regnamespace AND relkind IN ('r','p','v','m','f','S')",
  )
  if (requireCurrent) guard(row.history, "Voer eerst de platformsetup uit.")
  if (!row.history) {
    guard(!objects.rowCount, "Database is niet leeg en heeft geen platformhistorie.")
  } else {
    const names = readdirSync(migrations, { withFileTypes: true })
      .filter((x) => x.isDirectory())
      .map((x) => x.name)
      .sort()
    const applied = await db.query(
      "SELECT migration_name,checksum,finished_at FROM public._prisma_migrations WHERE rolled_back_at IS NULL ORDER BY migration_name",
    )
    guard(
      applied.rowCount > 0 &&
        (!requireCurrent || applied.rowCount === names.length) &&
        applied.rows.every(
          (r, i) =>
            r.finished_at &&
            r.migration_name === names[i] &&
            r.checksum ===
              createHash("sha256")
                .update(readFileSync(migrations + "/" + names[i] + "/migration.sql"))
                .digest("hex"),
        ),
      "Onbekende, gewijzigde of onvoltooide migratiehistorie.",
    )
    const allowed = new Set([...tables, "_prisma_migrations", "audit_logs", "tenants", "storefront_routes"])
    guard(
      objects.rows.every((r) => allowed.has(r.relname)) &&
        objects.rows.some((r) => r.relname === "platform_users"),
      "Onverwachte objecten in de platformdatabase.",
    )
  }
  const existing = await db.query(
    `SELECT rolname,rolcanlogin AND NOT (rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls)
 AND NOT EXISTS(SELECT FROM pg_auth_members WHERE member=r.oid)
 AND NOT EXISTS(SELECT FROM pg_class WHERE relowner=r.oid AND relnamespace='public'::regnamespace)
 AND NOT EXISTS(SELECT FROM pg_database WHERE datdba=r.oid) AS limited
 FROM pg_roles r WHERE rolname=ANY($1)`,
    [roles],
  )
  guard(
    existing.rows.every((r) => r.limited),
    "Bestaande rol heeft onverwachte rechten of eigendom.",
  )
  return existing.rows.map((r) => r.rolname)
}
function savedUrls(dir, url, existing, credentials) {
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  const info = lstatSync(dir)
  guard(info.isDirectory() && info.uid === process.getuid() && !(info.mode & 0o077), "Onveilige uitvoermap.")
  const file = dir + "/vercel.env"
  let saved
  try {
    const s = lstatSync(file)
    guard(s.isFile() && s.uid === process.getuid() && !(s.mode & 0o077), "Onveilig uitvoerbestand.")
    saved = parseEnv(readFileSync(file, "utf8"))
  } catch (error) {
    if (error.code !== "ENOENT") throw error
  }
  const urls = roles.map((role, i) => {
    const app = new URL(url)
    if (app.hostname.endsWith(".neon.tech")) app.hostname = app.hostname.replace(".", "-pooler.")
    app.username = role
    if (saved) {
      const old = new URL(saved[variables[i]])
      app.password = old.password
      guard(app.password && app.href === old.href, "Opgeslagen verbinding wijkt af van het doel.")
    } else {
      const password = existing.includes(role) ? credentials[role] : randomBytes(32).toString("hex")
      guard(password, "Bestaande rol vereist het huidige wachtwoord.")
      app.password = encodeURIComponent(password)
    }
    return app
  })
  return {
    urls,
    save() {
      if (!saved)
        writeFileSync(file, urls.map((u, i) => variables[i] + "=" + u.href).join("\n") + "\n", {
          flag: "wx",
          mode: 0o600,
        })
    },
  }
}
async function rights(db, role) {
  const reader = role === roles[1]
  const {
    rows: [r],
  } = await db.query(
    `SELECT has_schema_privilege($1,'public','CREATE') AS ddl,
 has_database_privilege($1,current_database(),'CREATE') AS dbddl,
 has_table_privilege($1,'public._prisma_migrations','SELECT,INSERT,UPDATE,DELETE') AS history,
 has_table_privilege($1,'public.audit_logs','UPDATE,DELETE') AS audit,
 has_table_privilege($1,'public.tenants','DELETE') AS removal,
 has_table_privilege($1,'public.storefront_routes','SELECT') AS routes,
 has_table_privilege($1,'public.tenants','INSERT,UPDATE') AS write,
 EXISTS(SELECT FROM pg_class WHERE relnamespace='public'::regnamespace AND relkind IN ('r','v')
 AND relname<>'storefront_routes' AND has_table_privilege($1,oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')) AS base`,
    [role],
  )
  guard(
    !r.ddl && !r.dbddl && !r.history && !r.audit && !r.removal && (reader ? r.routes && !r.base : r.write),
    "Onverwachte effectieve rechten.",
  )
}
export async function provision({ url, dir, apply = false, credentials = {} }) {
  guard(url.hostname === "127.0.0.1" || neonTarget(url.href).href === url.href, "Ongeldige doelverbinding.")
  const db = await connection(url)
  try {
    if (apply)
      guard(
        (await db.query("SELECT pg_try_advisory_lock(170031,12) AS ok")).rows[0].ok,
        "Setup is al actief.",
      )
    const existing = await inspect(db, url)
    if (!apply) return { existing }
    const { urls, save } = savedUrls(dir, url, existing, credentials)
    for (const [i, role] of roles.entries()) {
      if (existing.includes(role)) {
        const client = await connection(urls[i])
        await client.end()
      }
    }
    save()
    await deploy("platform", url.href)
    await inspect(db, url)
    await db.query("BEGIN")
    try {
      for (const [i, role] of roles.entries()) {
        if (!existing.includes(role))
          await db.query(
            "CREATE ROLE " +
              role +
              " LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD " +
              pg.escapeLiteral(decodeURIComponent(urls[i].password)),
          )
      }
      await db.query(`REVOKE CREATE ON SCHEMA public FROM PUBLIC;
 GRANT CONNECT ON DATABASE ${pg.escapeIdentifier(url.pathname.slice(1))} TO platform_app,platform_reader;
 REVOKE ALL ON SCHEMA public FROM platform_app,platform_reader;
 GRANT USAGE ON SCHEMA public TO platform_app,platform_reader;
 REVOKE ALL ON ALL TABLES IN SCHEMA public FROM platform_app,platform_reader;
 GRANT SELECT ON public.storefront_routes TO platform_reader;
 GRANT SELECT, INSERT, UPDATE, DELETE ON ${tables.map((t) => "public." + t).join(",")} TO platform_app;
 GRANT SELECT,INSERT,UPDATE ON public.tenants TO platform_app;
 GRANT SELECT,INSERT ON public.audit_logs TO platform_app;`)
      for (const role of roles) await rights(db, role)
      await db.query("COMMIT")
    } catch (error) {
      await db.query("ROLLBACK")
      throw error
    }
    for (const [i, app] of urls.entries()) {
      const client = await connection(app)
      try {
        const {
          rows: [r],
        } = await client.query("SELECT current_user AS role,current_database() AS db")
        guard(r.role === roles[i] && r.db === url.pathname.slice(1), "Onjuiste runtimeverbinding.")
        await client.query(
          i
            ? "SELECT hostname FROM public.storefront_routes LIMIT 0"
            : "SELECT id FROM public.platform_users LIMIT 0",
        )
      } finally {
        await client.end()
      }
    }
    return { existing }
  } finally {
    await db.end()
  }
}
