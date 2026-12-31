import { timingSafeEqual } from "node:crypto"
import { z } from "zod"
import { activate, invite, publish } from "@/lib/invitations"
import { db } from "@/lib/db"

export async function POST(request: Request) {
  const key = process.env.DOMAIN_API_SECRET
  const supplied = Buffer.from(request.headers.get("authorization") || "")
  const expected = Buffer.from("Bearer " + key)
  if (!key || key.length < 32 || supplied.length !== expected.length || !timingSafeEqual(supplied, expected))
    return new Response(null, { status: 403 })
  try {
    const body = await request.json()
    const id = z.uuid().parse(body.id)
    if (body.operation === "invite") {
      await invite(id, null)
      return Response.json({ ok: true })
    }
    if (body.operation === "activate") {
      return Response.json(
        await activate(
          id,
          z
            .string()
            .regex(/^[\w-]{43}$/)
            .parse(body.token),
          z
            .string()
            .regex(/^\$2[ab]\$12\$[./a-zA-Z0-9]{53}$/)
            .parse(body.passwordHash),
        ),
      )
    }
    const { user, email } = z.object({ user: z.uuid(), email: z.email() }).parse(body)
    if (body.operation === "publish")
      return Response.json(await publish(id, user, email, z.hostname().parse(body.hostname)))
    const invitation = await db().tenant_invitations.findFirstOrThrow({
      where: {
        id: user,
        tenant_id: id,
        email,
        used_at: { not: null },
        revoked_at: null,
        tenants: { status: "setup", owner_email: email },
      },
    })
    const setting = "setup:" + invitation.tenant_id
    if (body.operation === "read")
      return Response.json({
        draft: (await db().platform_settings.findUnique({ where: { key: setting } }))?.value ?? null,
      })
    if (body.operation === "save" && body.draft && JSON.stringify(body.draft).length < 50000) {
      await db().platform_settings.upsert({
        where: { key: setting },
        create: { key: setting, value: body.draft },
        update: { value: body.draft, updated_at: new Date() },
      })
      return Response.json({ ok: true })
    }
  } catch {
    return new Response(null, { status: 403 })
  }
  return new Response(null, { status: 400 })
}
