import { domainToASCII } from "node:url"
import { isIP } from "node:net"
import { z } from "zod"
import { audit, type Tx } from "./db"

export const statuses = {
  pending: "In afwachting",
  provisioning: "Installeren",
  setup: "Inrichting",
  active: "Actief",
  failed: "Mislukt",
  suspended: "Geblokkeerd",
  archived: "Gearchiveerd",
}
export type Status = keyof typeof statuses
export const features = { reviews: "Productreviews", wishlist: "Verlanglijst", newsletter: "Nieuwsbrief" }
export const domain = process.env.PLATFORM_DOMAIN || "localhost"
export const version = "0009"
const reserved = new Set(["admin", "api", "www", "mail", "support", "platform", "hooks"])
const label = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/
const details = z.object({
  name: z.string().trim().min(2).max(100),
  owner_name: z.string().trim().min(2).max(100),
  owner_email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  default_locale: z.enum(["nl", "en"]),
  currency: z.enum(["EUR", "USD"]),
})
const registration = details.extend({
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(label)
    .refine((s) => !reserved.has(s)),
  hostname: z
    .string()
    .trim()
    .max(254)
    .refine((s) => !/[\s:/@?#\\%]/.test(s))
    .transform((s) => (s ? domainToASCII(s.replace(/\.$/, "")).toLowerCase() : ""))
    .refine(
      (s) =>
        !s ||
        (s.length <= 253 &&
          !isIP(s) &&
          s.includes(".") &&
          s.split(".").every((l) => label.test(l)) &&
          s !== domain &&
          !s.endsWith("." + domain) &&
          !s.endsWith(".localhost")),
    )
    .default(""),
  request_key: z.uuid(),
})
export class Invalid extends Error {}
export async function change(tx: Tx, actor: string, form: FormData) {
  const values = Object.fromEntries(form)
  if (values.action === "create") {
    const { slug, hostname, request_key, ...data } = registration.parse(values)
    if (values.hostname && !hostname) throw new Invalid()
    const shop = await tx.tenants.create({
      data: {
        ...data,
        slug,
        tenant_domains: {
          create: [
            { hostname: slug + "." + domain, type: "subdomain" },
            ...(hostname ? [{ hostname, type: "custom" }] : []),
          ],
        },
        provisioning_jobs: {
          create: {
            request_key,
            send_invitation: values.invite === "on",
            sample_products: values.samples === "on",
          },
        },
      },
    })
    await audit(tx, actor, "Webshop aangevraagd", shop.name, shop.id)
    return shop.id
  }
  const id = z.uuid().parse(values.id)
  const [shop] = await tx.$queryRaw<
    { slug: string; name: string; status: Status }[]
  >`SELECT slug,name,status::text FROM tenants WHERE id=${id}::uuid FOR UPDATE`
  if (!shop || shop.status === "archived") throw new Invalid()
  let action: string
  if (values.action === "edit") {
    const data = details.parse(values)
    await tx.tenants.update({ where: { id }, data })
    action = "Gegevens gewijzigd"
  } else if (values.action === "features") {
    for (const feature of Object.keys(features)) {
      const enabled = values[feature] === "on"
      await tx.tenant_features.upsert({
        where: { tenant_id_feature: { tenant_id: id, feature } },
        create: { tenant_id: id, feature, enabled },
        update: { enabled },
      })
    }
    action = "Functies gewijzigd"
  } else {
    const target = z.enum(["active", "suspended", "archived"]).parse(values.action)
    if (target === "active" && shop.status !== "suspended") throw new Invalid()
    if (target === "suspended" && shop.status !== "active") throw new Invalid()
    if (target === "archived") {
      if (shop.status === "provisioning" || values.confirm !== shop.slug || values.archive !== "on")
        throw new Invalid()
      if (await tx.provisioning_jobs.count({ where: { tenant_id: id, status: "running" } }))
        throw new Invalid()
      await tx.provisioning_jobs.updateMany({
        where: { tenant_id: id, status: "pending" },
        data: { status: "cancelled", finished_at: new Date() },
      })
      await tx.tenant_invitations.updateMany({
        where: { tenant_id: id, used_at: null, revoked_at: null },
        data: { revoked_at: new Date() },
      })
    }
    await tx.tenants.update({ where: { id }, data: { status: target } })
    action = { active: "Gereactiveerd", suspended: "Geblokkeerd", archived: "Gearchiveerd" }[target]
  }
  await audit(tx, actor, action, shop.name, id)
  return id
}
