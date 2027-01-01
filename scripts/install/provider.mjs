import { createHmac } from "node:crypto"
import { connect, localConfig } from "../platform-local.mjs"
import { parseEnv } from "node:util"
import { readFileSync } from "node:fs"
import { z } from "zod"

export function requireSafe(ok) {
  if (!ok) throw new Error("Onverwachte configuratie of resource")
}
export function local() {
  const { url } = localConfig()
  const env = parseEnv(readFileSync("apps/platform/.env.local", "utf8"))
  requireSafe(env.PLATFORM_DATABASE_URL === url("platform_dev"))
  return {
    platform: env.PLATFORM_DATABASE_URL,
    secret: env.DOMAIN_API_SECRET,
    admin: url("postgres", "postgres"),
    key: env.TENANT_CREDENTIALS_KEY,
    provider: "docker",
    project: "on-storify-dev",
    branch: "local",
    domain: "localhost",
    port: 3000,
  }
}

// Explicit opt-in only. Management credentials stay in the worker.
export function neon(env) {
  const {
    NEON_PROJECT_ID: project,
    NEON_BRANCH_ID: branch,
    NEON_API_KEY: token,
    NEON_ADMIN_DIRECT_URL: admin,
    PLATFORM_DOMAIN: domain,
    PLATFORM_DIRECT_URL: platform,
    TENANT_CREDENTIALS_KEY: key,
  } = env
  const url = new URL(admin)
  requireSafe(
    token &&
      /^[a-z0-9-]+$/.test(project || "") &&
      /^br-[a-z0-9-]+$/.test(branch || "") &&
      env.CONFIRM_NEON_TARGET === project + "/" + branch &&
      z.hostname().safeParse(domain).success &&
      domain.includes(".") &&
      /^ep-[a-z0-9-]+\..+\.neon\.tech$/.test(url.hostname) &&
      !url.hostname.includes("-pooler.") &&
      url.searchParams.get("sslmode") === "verify-full" &&
      new URL(platform).searchParams.get("sslmode") === "verify-full" &&
      !new URL(platform).hostname.includes("-pooler.") &&
      url.hostname !== new URL(platform).hostname &&
      /^[a-z_][a-z0-9_]*$/.test(url.username),
  )
  return { provider: "neon", secret: env.DOMAIN_API_SECRET, project, branch, admin, token, domain, platform, key }
}
export function target(c, id) {
  requireSafe(z.uuid().safeParse(id).success && /^[0-9a-f]{64}$/i.test(c.key))
  const name = "shop_" + id.replaceAll("-", "")
  const role = name + "_app"
  const direct = new URL(c.admin)
  requireSafe(
    c.provider === "docker"
      ? direct.hostname === "127.0.0.1" && c.domain === "localhost"
      : c.provider === "neon",
  )
  direct.pathname = "/" + name
  const app = new URL(direct)
  app.username = role
  app.password = createHmac("sha256", Buffer.from(c.key, "hex"))
    .update("shop-role-v1/" + id)
    .digest("hex")
  if (c.provider === "neon") app.hostname = app.hostname.replace(".", "-pooler.")
  return { name, role, direct: direct.href, app: app.href }
}

export async function neonDatabase(c, name, first, send = fetch, allowCreate = true) {
  const base = "https://console.neon.tech/api/v2/projects/" + c.project + "/branches/" + c.branch
  const owner = new URL(c.admin).username
  async function api(path, body) {
    const res = await send(base + path, {
      method: body ? "POST" : "GET",
      redirect: "error",
      signal: AbortSignal.timeout(15000),
      headers: { Authorization: "Bearer " + c.token, "Content-Type": "application/json" },
      body: body && JSON.stringify(body),
    })
    requireSafe(res.ok)
    return res.json()
  }
  const { endpoints } = await api("/endpoints")
  requireSafe(endpoints.some((e) => e.host === new URL(c.admin).hostname && e.type === "read_write"))
  const { databases } = await api("/databases")
  const found = databases.find((d) => d.name === name)
  if (found) requireSafe(!first && found.owner_name === owner)
  else {
    requireSafe(allowCreate)
    const { database } = await api("/databases", { database: { name, owner_name: owner } })
    requireSafe(database.name === name && database.owner_name === owner)
  }
}
export async function createDatabase(c, t, first) {
  const admin = await connect(c.admin)
  try {
    const existing = await admin.query(
      "SELECT datdba::regrole::text=current_user AS owned FROM pg_database WHERE datname=$1",
      [t.name],
    )
    if (existing.rowCount) requireSafe(!first && existing.rows[0].owned)
    if (c.provider === "neon") await neonDatabase(c, t.name, first)
    else if (!existing.rowCount) await admin.query("CREATE DATABASE " + t.name)
    await admin.query("REVOKE ALL ON DATABASE " + t.name + " FROM PUBLIC")
  } finally {
    await admin.end()
  }
}
export async function withTarget(t, fn, app = false) {
  const db = await connect(app ? t.app : t.direct)
  try {
    const {
      rows: [row],
    } = await db.query("SELECT current_database() AS name,current_user AS role")
    requireSafe(row.name === t.name && row.role === (app ? t.role : new URL(t.direct).username))
    return await fn(db)
  } finally {
    await db.end()
  }
}
export async function permissions(t) {
  await withTarget(t, async (db) => {
    const role = t.role
    const exists = await db.query(
      "SELECT rolcanlogin AND NOT (rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls) AND NOT EXISTS (SELECT FROM pg_auth_members WHERE member=r.oid) AS limited FROM pg_roles r WHERE rolname=$1",
      [role],
    )
    await db.query("BEGIN")
    if (!exists.rowCount)
      await db.query("CREATE ROLE " + role + " LOGIN PASSWORD '" + new URL(t.app).password + "'")
    else requireSafe(exists.rows[0].limited)
    requireSafe(
      !(
        await db.query(
          "SELECT FROM pg_database WHERE datallowconn AND NOT datistemplate AND datname NOT IN ('postgres',current_database()) AND has_database_privilege($1,datname,'CONNECT')",
          [role],
        )
      ).rowCount,
    )
    await db.query(
      "GRANT CONNECT ON DATABASE " +
        t.name +
        " TO " +
        role +
        "; REVOKE ALL ON SCHEMA public FROM PUBLIC; GRANT USAGE ON SCHEMA public TO " +
        role +
        "; GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO " +
        role +
        "; REVOKE ALL ON _prisma_migrations,schema_migrations FROM " +
        role +
        "; GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO " +
        role +
        "; REVOKE ALL ON SEQUENCE schema_migrations_id_seq FROM " +
        role,
    )
    await db.query("COMMIT")
  })
}
