import { publication } from "@/lib/services/publication"
import { onboarding } from "@/lib/onboarding"
import { revalidateStorefront } from "@/lib/revalidate-storefront"
import { trustedOrigin } from "@/lib/shop-origin"
export async function POST(request: Request) {
  try {
    const check = await publication()
    if (!check.ready || (await request.formData()).get("origin") !== check.origin)
      return new Response("Controleer de inrichting en het winkeladres opnieuw.", { status: 409 })
    const { hostname } = await onboarding("publish", { hostname: new URL(check.origin).hostname })
    await revalidateStorefront()
    return Response.redirect(trustedOrigin(hostname), 303)
  } catch {
    return new Response("Publicatie geweigerd. Controleer de winkelstatus.", { status: 403 })
  }
}
