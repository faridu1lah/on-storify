import type { MetadataRoute } from "next"
import { getSiteUrl } from "@/lib/public-url"

export const dynamic = "force-dynamic"

export default async function robots(): Promise<MetadataRoute.Robots> {
  const baseUrl = await getSiteUrl()

  return {
    rules: [
      {
        userAgent: "*",
        disallow: ["/admin", "/account", "/checkout", "/cart", "/login", "/register", "/verify-email", "/forgot-password", "/reset-password"],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  }
}
