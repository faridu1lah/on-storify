import { getSitemapEntries, serializeSitemap } from "@/lib/sitemaps"

export const revalidate = 3600

export async function GET(_request: Request, { params }: { params: Promise<{ name: string }> }) {
    const { name } = await params
    if (!name.endsWith(".xml")) return new Response("Not Found", { status: 404 })

    const entries = await getSitemapEntries(name.slice(0, -4))
    if (!entries) return new Response("Not Found", { status: 404 })

    return new Response(serializeSitemap(entries), {
        headers: {
            "Content-Type": "application/xml",
        },
    })
}
