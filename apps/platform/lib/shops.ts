import { z } from "zod"
import { details, registrationFor } from "./registration.mjs"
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
export { version } from "./release.mjs"
const registration = registrationFor(domain)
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
    { slug: string; name: string; status: Status; owner_email: string }[]
  >`SELECT slug,name,owner_email,status::text FROM tenants WHERE id=${id}::uuid FOR UPDATE`
  if (
    !shop ||
    shop.status === "archived" ||
    shop.status === "provisioning" ||
    (await tx.provisioning_jobs.count({ where: { tenant_id: id, status: "running" } }))
  )
    throw new Invalid()
  let action: string
  if (values.action === "edit") {
    const data = details.parse(values)
    if (data.owner_email !== shop.owner_email) {
      if (
        shop.status === "setup" &&
        (await tx.tenant_invitations.count({ where: { tenant_id: id, used_at: { not: null } } }))
      )
        throw new Invalid()
      await tx.tenant_invitations.updateMany({
        where: { tenant_id: id, used_at: null, revoked_at: null },
        data: { revoked_at: new Date() },
      })
    }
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
      if (values.confirm !== shop.slug || values.archive !== "on") throw new Invalid()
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
