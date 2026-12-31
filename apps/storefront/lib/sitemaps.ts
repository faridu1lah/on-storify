import {shopUrl} from "./shop-origin"
import type { MetadataRoute } from "next"
import { getSiteUrl } from "@/lib/public-url"
import { getCollectionSeoEntries } from "@/lib/services/collections.service"
import { getActiveHomePage, getPublishedPages } from "@/lib/services/pages.service"
import { getProductSeoEntries } from "@/lib/services/products.service"

export const PRODUCTS_PER_SITEMAP = 5000

export async function getSitemapIds() {
    const products = await getProductSeoEntries()
    const productSitemapCount = Math.ceil(products.length / PRODUCTS_PER_SITEMAP)

    return [
        "pages",
        ...Array.from({ length: productSitemapCount }, (_, index) => `products-${index + 1}`),
    ]
}

export async function getSitemapEntries(id: string): Promise<MetadataRoute.Sitemap | null> {
    const baseUrl = await getSiteUrl()

    if (id === "pages") {
        const [collections, pages, activeHomePage] = await Promise.all([
            getCollectionSeoEntries(),
            getPublishedPages(),
            getActiveHomePage(),
        ])

        return [
            {
                url: shopUrl(baseUrl,`/`),
                lastModified: activeHomePage?.updatedAt ? new Date(activeHomePage.updatedAt) : undefined,
                changeFrequency: "weekly",
                priority: 1,
            },
            ...pages
                .filter((page) => !page.isHomePage)
                .map((page) => ({
                    url: shopUrl(baseUrl,`/${page.slug}`),
                    lastModified: new Date(page.updatedAt),
                    changeFrequency: (page.slug === "shop" ? "daily" : "monthly") as "daily" | "monthly",
                    priority: 0.9,
                })),
            ...collections.map((collection) => ({
                url: shopUrl(baseUrl,`/collections/${collection.slug}`),
                lastModified: new Date(collection.updatedAt),
                changeFrequency: "weekly" as const,
                priority: 0.7,
            })),
        ]
    }

    const match = /^products-(\d+)$/.exec(id)
    if (!match) return null

    const productPage = Number(match[1])
    if (!Number.isInteger(productPage) || productPage < 1) return null

    const products = await getProductSeoEntries()
    const start = (productPage - 1) * PRODUCTS_PER_SITEMAP
    if (start >= products.length) return null

    return products.slice(start, start + PRODUCTS_PER_SITEMAP).map((product) => ({
        url: shopUrl(baseUrl,`/shop/${product.slug}`),
        lastModified: new Date(product.updatedAt),
        changeFrequency: "weekly",
        priority: 0.8,
    }))
}

export function escapeSitemapXml(value: string) {
    return value
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&apos;")
}

export function serializeSitemap(entries: MetadataRoute.Sitemap) {
    const urls = entries.map((entry) => {
        const fields = [
            `<loc>${escapeSitemapXml(entry.url)}</loc>`,
            entry.lastModified
                ? `<lastmod>${escapeSitemapXml(new Date(entry.lastModified).toISOString())}</lastmod>`
                : "",
            entry.changeFrequency ? `<changefreq>${entry.changeFrequency}</changefreq>` : "",
            entry.priority !== undefined ? `<priority>${entry.priority}</priority>` : "",
        ].filter(Boolean)

        return `  <url>${fields.join("")}</url>`
    })

    return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>`
}
