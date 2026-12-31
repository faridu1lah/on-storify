import { ownerDomains } from "@/lib/domains"
import { shopHost } from "@/lib/shop-host"
export async function POST(request: Request) {
  const { origin } = shopHost(request.headers.get("host"))
  if (request.headers.get("origin") !== origin) return new Response(null, { status: 403 })
  const form = Object.fromEntries(await request.formData())
  if (!["add", "primary", "remove", "txt", "dns", "ssl", "check"].includes(String(form.operation)))
    return new Response(null, { status: 400 })
  try {
    await ownerDomains(form)
  } catch {
    return new Response("Geen toegang of ongeldige domeinactie. Controleer of dit domein al gekoppeld is.", {
      status: 403,
    })
  }
  return Response.redirect(origin + "/admin/settings/domains", 303)
}
