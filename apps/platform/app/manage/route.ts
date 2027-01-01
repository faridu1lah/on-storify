import { version, checksum } from "@/lib/release.mjs"
import { invite } from "@/lib/invitations"
import { domains } from "@/lib/domains"
import { NextResponse } from "next/server"
import { z } from "zod"
import { session, login, cookie, ttl } from "@/lib/auth"
import { db, audit } from "@/lib/db"
import { change, Invalid } from "@/lib/shops"

export async function POST(request: Request) {
  const origin = request.headers.get("origin")
  if (!origin || new URL(origin).host !== request.headers.get("host"))
    return new Response(null, { status: 403 })
  const go = (path: string) => NextResponse.redirect(new URL(path, origin), 303)
  const form = await request.formData()
  const action = form.get("action")
  if (action === "login") {
    const token = await login(form)
    if (token === "invalid" || token === "limited") return go("/login?error=" + token)
    const response = go("/")
    response.cookies.set(cookie, token, {
      httpOnly: true,
      secure: origin.startsWith("https:"),
      sameSite: "strict",
      path: "/",
      maxAge: ttl,
    })
    return response
  }
  const current = await session()
  if (!current) return go("/login")
  const actor = current.user_id
  if (action === "logout" || action === "revoke") {
    await db().$transaction(async (tx) => {
      await tx.platform_sessions.updateMany({
        where: { user_id: actor, revoked_at: null, ...(action === "logout" ? { id: current.id } : {}) },
        data: { revoked_at: new Date() },
      })
      await audit(tx, actor, action === "logout" ? "Afgemeld" : "Alle sessies ingetrokken", "Platform")
    })
    const response = go("/login")
    response.cookies.delete(cookie)
    return response
  }
  try {
    if (action === "retryMaintenance") {
      const job = z.uuid().parse(form.get("job"))
      await db().$transaction(async (tx) => {
        const task = await tx.maintenance_jobs.findUnique({ where: { id: job } })
        if (!task || task.status !== "failed") throw new Invalid()
        if (task.tenant_id) {
          const target = await tx.tenant_databases.findFirst({
            where: {
              tenant_id: task.tenant_id, status: "active",
              provider: process.env.PLATFORM_DOMAIN ? "neon" : "docker",
              tenants: { status: task.kind === "Winkelmail" ? "active" : { in: ["active", "setup"] } },
            },
          })
          if (!target) throw new Invalid()
        }
        const updated = await tx.maintenance_jobs.updateMany({
          where: { id: job, status: "failed" },
          data: { status: "pending", attempts: 0, due_at: new Date(), finished_at: null, safe_error: null },
        })
        if (updated.count !== 1) throw new Invalid()
        await audit(tx, actor, "Onderhoud hervat", job, task.tenant_id ?? undefined)
      })
      return go("/taken?saved=1")
    }
    if (action === "migrate" || action === "retryMigration") {
      const id = z.uuid().parse(form.get("id"))
      await db().$transaction(async (tx) => {
        const target = await tx.tenant_databases.findFirst({
          where: {
            tenant_id: id,
            status: "active",
            provider: process.env.PLATFORM_DOMAIN ? "neon" : "docker",
            tenants: { status: { in: ["setup", "active", "suspended"] } },
          },
        })
        if (!target) throw new Invalid()
        if (action === "retryMigration") {
          const result = await tx.migration_runs.updateMany({
            where: {
              id: z.uuid().parse(form.get("run")),
              tenant_id: id,
              status: "failed",
              version,
              checksum,
            },
            data: { status: "pending", due_at: new Date(), finished_at: null, safe_error: null, attempts: 0 },
          })
          if (!result.count) throw new Invalid()
        } else {
          if (
            await tx.migration_runs.count({
              where: { tenant_id: id, status: { in: ["pending", "running", "failed"] }, version },
            })
          )
            throw new Invalid()
          await tx.migration_runs.create({ data: { tenant_id: id, status: "pending", version, checksum } })
        }
        await audit(tx, actor, action === "migrate" ? "Migratie gepland" : "Migratie hervat", version, id)
      })
      return go("/migraties?saved=1")
    }
    if (action === "invite") {
      const id = z.uuid().parse(form.get("id"))
      try {
        await invite(id, actor)
      } catch {
        return go("/webshops/" + id + "/uitnodigingen?error=invite")
      }
      return go("/webshops/" + id + "/uitnodigingen?saved=1")
    }
    if (action === "domain") {
      await domains(Object.fromEntries(form), { admin: actor })
      return go("/webshops/" + z.uuid().parse(form.get("id")) + "/domeinen?saved=1")
    }
    const id = await db().$transaction((tx) => change(tx, actor, form))
    return go("/webshops/" + id + "?saved=1")
  } catch (error) {
    const code =
      error instanceof z.ZodError || error instanceof Invalid
        ? "invalid"
        : (error as { code?: string })?.code === "P2002"
          ? "duplicate"
          : "failed"
    await audit(db(), actor, "Wijziging geweigerd", code, undefined, "Geweigerd")
    const id = z.uuid().safeParse(form.get("id"))
    return go(
      (action === "create"
        ? "/webshops/nieuw"
        : id.success
          ? "/webshops/" + id.data + (action === "domain" ? "/domeinen" : "")
          : "/webshops") +
        "?error=" +
        code,
    )
  }
}
