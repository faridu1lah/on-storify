import { getSiteUrl } from "@/lib/public-url"
import { escapeSitemapXml, getSitemapIds } from "@/lib/sitemaps"

export const dynamic = "force-dynamic"

export async function GET() {
    const baseUrl = await getSiteUrl()
    const sitemapIds = await getSitemapIds()

    const entries = sitemapIds
        .map((id) => `  <sitemap><loc>${escapeSitemapXml(`${baseUrl}/sitemap/${id}.xml`)}</loc></sitemap>`)
        .join("\n")

    return new Response(
        `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</sitemapindex>`,
        {
            headers: {
                "Content-Type": "application/xml",
            },
        }
    )
}
