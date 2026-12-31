import { timingSafeEqual } from "node:crypto"
import { z } from "zod"
import { checkDomains, domains } from "@/lib/domains"

export async function POST(request: Request) {
  const key = process.env.DOMAIN_API_SECRET
  const supplied = Buffer.from(request.headers.get("authorization") || "")
  const expected = Buffer.from("Bearer " + key)
  if (!key || key.length < 32 || supplied.length !== expected.length || !timingSafeEqual(supplied, expected))
    return new Response(null, { status: 403 })
  try {
    const body = await request.json()
    if (body.operation === "poll") return Response.json(await checkDomains())
    const { owner, user } = z.object({ owner: z.email(), user: z.uuid() }).parse(body)
    return Response.json((await domains(body, { owner, user })) ?? { ok: true })
  } catch {
    return new Response(null, { status: 403 })
  }
}
