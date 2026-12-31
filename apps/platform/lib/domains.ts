import "server-only"
import { randomBytes } from "node:crypto"
import { z } from "zod"
import { audit, db } from "./db"
import { registrationFor } from "./registration.mjs"
import { domain, Invalid } from "./shops"
import { localMode, provider } from "./domain-provider.mjs"
import type { domain_status } from "../../../database/platform/generated/enums"

type Actor = { admin: string } | { owner: string; user: string } | { worker: true } | { viewer: true }
type RecordData = { type: string; domain: string; value: string }
type Data = {
  token?: string
  attached?: boolean
  removing?: boolean
  records?: RecordData[]
  verification?: RecordData[]
  checked?: string
  mode?: string
}
const command = z.object({
  id: z.uuid(),
  operation: z.enum(["list", "add", "check", "primary", "remove", "txt", "dns", "ssl"]),
  domainId: z.uuid().optional(),
  hostname: z.string().optional(),
  value: z.string().max(120).optional(),
})
const fresh = (): Data => ({ token: randomBytes(24).toString("hex"), mode: localMode() ? "local" : "vercel" })
export async function domains(input: unknown, actor: Actor) {
  const { id, operation, hostname, domainId, value } = command.parse(input)
  const local = localMode()
  const actorId = "admin" in actor ? actor.admin : null
  const by = "owner" in actor ? "Eigenaar " + actor.user : "worker" in actor ? "Automatisch" : "Superadmin"
  const result = await db().$transaction(
    async (tx) => {
      const [shop] = await tx.$queryRaw<
        { status: string; owner_email: string }[]
      >`SELECT status,owner_email FROM tenants WHERE id=${id}::uuid FOR UPDATE`
      if (!shop || ("owner" in actor && actor.owner.toLowerCase() !== shop.owner_email.toLowerCase()))
        throw new Invalid()
      if (operation === "list") {
        const rows = await tx.tenant_domains.findMany({
          where: { tenant_id: id },
          orderBy: { hostname: "asc" },
        })
        return rows.map((d) => {
          const data = (d.verification_data || {}) as Data
          return {
            id: d.id,
            hostname: d.hostname,
            status: d.status,
            primary: d.is_primary,
            custom: d.type === "custom",
            local,
            token: data.token,
            removing: data.removing,
            checked: data.checked,
            records: [...(data.verification || []), ...(data.records || [])],
          }
        })
      }
      if (
        "viewer" in actor ||
        (!["active", "setup"].includes(shop.status) && !("admin" in actor && operation === "remove")) ||
        (await tx.provisioning_jobs.count({ where: { tenant_id: id, status: "running" } }))
      )
        throw new Invalid()
      const log = (target: string, result: string) =>
        audit(tx, actorId, by + " · Domein " + operation, target, id, result)
      if (operation === "add") {
        const host = registrationFor(domain).shape.hostname.parse(hostname)
        if (!host || (local && !host.endsWith(".demo.localhost"))) throw new Invalid()
        const old = await tx.tenant_domains.findUnique({ where: { hostname: host } })
        if (old) {
          if (old.status !== "disabled" || old.type !== "custom" || (old.verification_data as Data)?.removing)
            throw new Invalid()
          await tx.tenant_domains.delete({ where: { id: old.id, status: "disabled" } })
        }
        await tx.tenant_domains.create({
          data: {
            tenant_id: id,
            hostname: host,
            type: "custom",
            status: "verification_required",
            verification_data: fresh(),
          },
        })
        await log(host, "Gereserveerd")
        return
      }
      if (!domainId) throw new Invalid()
      const d = await tx.tenant_domains.findFirst({ where: { id: domainId, tenant_id: id } })
      if (!d) throw new Invalid()
      const select = async (next: string) => {
        await tx.tenant_domains.updateMany({
          where: { tenant_id: id, is_primary: true },
          data: { is_primary: false },
        })
        await tx.tenant_domains.update({
          where: { id: next, tenant_id: id, status: "active" },
          data: { is_primary: true },
        })
      }
      if (operation === "primary") {
        if (d.status !== "active") throw new Invalid()
        await select(d.id)
        await log(d.hostname, "Primair")
        return
      }
      if (d.type !== "custom") throw new Invalid()
      const data = (d.verification_data || {}) as Data
      if (data.mode && data.mode !== (local ? "local" : "vercel")) throw new Invalid()
      if (operation === "remove") {
        if (d.is_primary) {
          const replacement = await tx.tenant_domains.findFirst({
            where: { tenant_id: id, type: "subdomain", status: "active" },
          })
          if (!replacement) throw new Invalid()
          await select(replacement.id)
        }
        await tx.tenant_domains.update({
          where: { id: d.id },
          data: { status: "disabled", verified_at: null, verification_data: { ...data, removing: true } },
        })
        await log(d.hostname, "Uitgeschakeld")
        return
      }
      if (d.status === "disabled" || d.status === "active" || (!local && operation !== "check"))
        throw new Invalid()
      if (!data.token) Object.assign(data, fresh())
      let status: domain_status
      try {
        status = (await provider().check(d.hostname, data, operation, value)) as domain_status
      } catch {
        status = "error"
      }
      data.checked = new Date().toISOString()
      await tx.tenant_domains.update({
        where: { id: d.id },
        data: { status, verified_at: status === "active" ? new Date() : null, verification_data: data },
      })
      if (d.status !== status || !("worker" in actor)) await log(d.hostname, status)
    },
    { timeout: 40000 },
  )
  if (operation === "remove") {
    await db().$transaction(
      async (tx) => {
        const [row] = await tx.$queryRaw<
          { hostname: string; verification_data: Data }[]
        >`SELECT hostname,verification_data FROM tenant_domains WHERE id=${domainId}::uuid AND tenant_id=${id}::uuid AND status='disabled' FOR UPDATE`
        if (!row?.verification_data.removing) return
        await provider().remove(row.hostname, row.verification_data)
        await tx.tenant_domains.update({ where: { id: domainId }, data: { verification_data: {} } })
        await audit(tx, actorId, by + " · Ontkoppeld", row.hostname, id)
      },
      { timeout: 20000 },
    )
  }
  return result
}
export async function checkDomains() {
  const pending = await db().tenant_domains.findMany({
    where: {
      type: "custom",
      status: { notIn: ["active", "disabled"] },
      tenants: { status: { in: ["setup", "active"] } },
    },
    select: { id: true, tenant_id: true },
  })
  let errors = 0
  for (const d of pending) {
    try {
      await domains({ id: d.tenant_id, domainId: d.id, operation: "check" }, { worker: true })
    } catch {
      errors++
    }
  }
  return { count: pending.length, errors }
}
