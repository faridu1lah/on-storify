import { NextResponse, type NextRequest } from "next/server"

export function proxy(request: NextRequest) {
  const host = request.headers.get("host")?.toLowerCase()
  const local =
    !process.env.PLATFORM_DOMAIN && !process.env.VERCEL &&
    /^(admin\.localhost|localhost|127\.0\.0\.1)(:\d+)?$/.test(host ?? "")
  if (!local && (!process.env.PLATFORM_DOMAIN || host !== "admin." + process.env.PLATFORM_DOMAIN)) {
    return new NextResponse("Onbekend domein", { status: 404 })
  }
  if (
    request.method === "POST" &&
    request.headers.get("origin") !== (local ? "http://" : "https://") + host
  ) {
    return new NextResponse("Ongeldige herkomst", { status: 403 })
  }
  const response = NextResponse.next()
  response.headers.set("X-Robots-Tag", "noindex, nofollow")
  response.headers.set("X-Frame-Options", "DENY")
  response.headers.set("Cache-Control", "private, no-store")
  response.headers.set("Referrer-Policy", "same-origin")
  return response
}
