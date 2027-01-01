import "server-only"
import { createHash, createDecipheriv, randomBytes } from "node:crypto"
import { mkdir, writeFile } from "node:fs/promises"
import path from "node:path"
import { Client } from "pg"
import nodemailer from "nodemailer"
import { z } from "zod"
import { audit, db, type Tx } from "./db"
import { Invalid } from "./shops"

const hash = (token: string) => createHash("sha256").update(token).digest("hex")
export const localMailbox = () =>
  !process.env.PLATFORM_DOMAIN &&
  !process.env.VERCEL &&
  ["localhost", "127.0.0.1", "[::1]"].includes(new URL(process.env.PLATFORM_DATABASE_URL!).hostname)
async function locked(tx: Tx, id: string) {
  const [shop] = await tx.$queryRaw<
    { status: string; owner_email: string; owner_name: string; name: string }[]
  >`SELECT status,owner_email,owner_name,name FROM tenants WHERE id=${id}::uuid FOR UPDATE`
  if (
    shop?.status !== "setup" ||
    (await tx.provisioning_jobs.count({ where: { tenant_id: id, status: "running" } }))
  )
    throw new Invalid()
  return shop
}
async function deliver(id: string, to: string, name: string, host: string, token: string) {
  const origin = localMailbox()
    ? "http://" + host + ":" + (process.env.LOCAL_STOREFRONT_PORT || "3000")
    : "https://" + host
  const subject = "Activeer je webshop " + name.replace(/[\r\n]/g, " ")
  const text =
    subject +
    "\n\nStel binnen 24 uur je wachtwoord in via deze eenmalige link.\n" +
    origin +
    "/activate#" +
    token +
    "\n\nGeen aanvraag gedaan? Negeer deze e-mail."
  if (process.env.LOCAL_SANDBOX && (!localMailbox() || process.env.LOCAL_SANDBOX !== "1" || process.env.RAILWAY_ENVIRONMENT_ID)) throw new Invalid()
  if (localMailbox()) {
    if (!host.endsWith(".localhost")) throw new Invalid()
    if (process.env.LOCAL_SANDBOX) {
      const transport = nodemailer.createTransport({
        host: "127.0.0.1", port: 11025, ignoreTLS: true,
        connectionTimeout: 2000, greetingTimeout: 2000, socketTimeout: 3000,
      })
      await transport.sendMail({ from: "On-Storify <platform@example.test>", to, subject, text })
      return
    }
    const dir = process.env.LOCAL_MAIL_DIR || path.join(process.cwd(), ".local-mail")
    await mkdir(dir, { recursive: true, mode: 0o700 })
    await writeFile(
      path.join(dir, id + ".eml"),
      "From: On-Storify <platform@example.test>\nTo: " +
        to +
        "\nSubject: " +
        subject +
        "\nContent-Type: text/plain; charset=utf-8\n\n" +
        text,
      { flag: "wx", mode: 0o600 },
    )
    return
  }
  if (
    !process.env.PLATFORM_DOMAIN ||
    host.endsWith(".localhost") ||
    !host.endsWith("." + process.env.PLATFORM_DOMAIN)
  )
    throw new Invalid()
  const url = process.env.PLATFORM_SMTP_URL
  if (!url?.startsWith("smtps://") || !process.env.PLATFORM_MAIL_FROM) throw new Invalid()
  const transport = nodemailer.createTransport(url)
  await transport.sendMail({ from: process.env.PLATFORM_MAIL_FROM, to, subject, text })
}
export async function invite(id: string, actor: string | null) {
  z.uuid().parse(id)
  const mail = await db().$transaction(async (tx) => {
    const shop = await locked(tx, id)
    if (await tx.tenant_invitations.count({ where: { tenant_id: id, used_at: { not: null } } }))
      throw new Invalid()
    if (!actor) {
      const job = await tx.provisioning_jobs.findFirst({
        where: { tenant_id: id, status: "succeeded", send_invitation: true },
      })
      if (!job || (await tx.tenant_invitations.count({ where: { tenant_id: id, revoked_at: null } }))) return
    }
    const route = await tx.tenant_domains.findFirst({
      where: { tenant_id: id, type: "subdomain", status: "active" },
    })
    if (!route) throw new Invalid()
    const email = z.email().parse(shop.owner_email)
    const token = randomBytes(32).toString("base64url")
    await tx.tenant_invitations.updateMany({
      where: { tenant_id: id, revoked_at: null },
      data: { revoked_at: new Date() },
    })
    const row = await tx.tenant_invitations.create({
      data: { tenant_id: id, email, token_hash: hash(token), expires_at: new Date(Date.now() + 86400000) },
    })
    await audit(tx, actor, "Uitnodiging aangemaakt", email, id)
    return { invitation: row.id, email, name: shop.name, host: route.hostname, token }
  })
  if (!mail) return
  try {
    await deliver(mail.invitation, mail.email, mail.name, mail.host, mail.token)
  } catch {
    await db().tenant_invitations.updateMany({
      where: { id: mail.invitation, used_at: null },
      data: { revoked_at: new Date() },
    })
    await audit(db(), actor, "Uitnodiging mislukt", mail.email, id, "Mislukt")
    throw new Invalid()
  }
  await audit(
    db(),
    actor,
    localMailbox() ? "Uitnodiging in lokale post" : "Uitnodiging verzonden",
    mail.email,
    id,
  )
}

export async function activate(id: string, token: string, passwordHash: string) {
  return db().$transaction(
    async (tx) => {
      const shop = await locked(tx, id)
      const row = await tx.tenant_invitations.findFirst({
        where: {
          tenant_id: id,
          email: shop.owner_email,
          token_hash: hash(token),
          used_at: null,
          revoked_at: null,
          expires_at: { gt: new Date() },
        },
      })
      if (!row) throw new Invalid()
      const target = await tx.tenant_databases.findFirstOrThrow({
        where: { tenant_id: id, status: "active" },
      })
      const [version, encoded] = target.encrypted_connection_url.split(":")
      if (!/^v[1-9]\d*$/.test(version)) throw new Invalid()
      const key =
        process.env["TENANT_CREDENTIALS_KEY_" + version.toUpperCase()] ??
        (version === "v1" ? process.env.TENANT_CREDENTIALS_KEY : undefined)
      const data = Buffer.from(encoded, "base64")
      const cipher = createDecipheriv("aes-256-gcm", Buffer.from(key || "", "hex"), data.subarray(0, 12))
      cipher.setAAD(Buffer.from(id))
      cipher.setAuthTag(data.subarray(-16))
      const url = new URL(Buffer.concat([cipher.update(data.subarray(12, -16)), cipher.final()]).toString())
      if (
        url.pathname !== "/" + target.database_name ||
        url.username !== target.database_role ||
        (localMailbox() && url.hostname !== "127.0.0.1")
      )
        throw new Invalid()
      if (!localMailbox()) url.searchParams.set("sslmode", "verify-full")
      const client = new Client({
        connectionString: url.href,
        connectionTimeoutMillis: 4000,
        statement_timeout: 5000,
      })
      await client.connect()
      try {
        await client.query("BEGIN")
        await client.query("LOCK TABLE users IN SHARE ROW EXCLUSIVE MODE")
        const created = await client.query(
          "INSERT INTO users(id,name,email,password_hash,role,email_verified) SELECT $1,$2,$3,$4,'admin',true WHERE NOT EXISTS(SELECT FROM users WHERE role='admin') AND EXISTS(SELECT FROM company WHERE id=$5) RETURNING id",
          [row.id, shop.owner_name, row.email, passwordHash, id],
        )
        if (!created.rowCount) {
          // A previous attempt may have committed in the shop just before a platform disconnect.
          const existing = await client.query(
            "SELECT FROM users WHERE id=$1 AND role='admin' AND email=$2 AND email_verified",
            [row.id, row.email],
          )
          if (!existing.rowCount) throw new Invalid()
        }
        await client.query("COMMIT")
      } finally {
        await client.end()
      }
      await tx.tenant_invitations.update({ where: { id: row.id }, data: { used_at: new Date() } })
      await audit(tx, null, "Eigenaar geactiveerd", row.email, id)
      return { email: row.email }
    },
    { timeout: 15000 },
  )
}
export async function publish(id: string, user: string, email: string, hostname: string) {
  return db().$transaction(async (tx) => {
    const shop = await locked(tx, id)
    if (
      shop.owner_email !== email ||
      !(await tx.tenant_invitations.count({
        where: { id: user, tenant_id: id, email, used_at: { not: null }, revoked_at: null },
      }))
    )
      throw new Invalid()
    const saved = await tx.platform_settings.findUnique({ where: { key: "setup:" + id } })
    if (!saved || !z.object({ completed: z.literal(true) }).safeParse(saved.value).success)
      throw new Invalid()
    const primary = await tx.tenant_domains.findFirstOrThrow({
      where: { tenant_id: id, hostname, is_primary: true, status: "active", verified_at: { not: null } },
    })
    await tx.tenants.update({ where: { id }, data: { status: "active" } })
    await tx.platform_settings.deleteMany({ where: { key: "setup:" + id } })
    await audit(tx, null, "Gepubliceerd door " + user, primary.hostname, id)
    return { hostname: primary.hostname }
  })
}
