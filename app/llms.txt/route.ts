import { getSiteUrl } from "@/lib/public-url"
import { stripHtml, truncate } from "@/lib/seo"
import { getCollections } from "@/lib/services/collections.service"
import { getCompanySettings } from "@/lib/services/company.service"
import { getPublishedPages } from "@/lib/services/pages.service"
import { getAllProducts } from "@/lib/services/products.service"

export const revalidate = 3600

function clean(value: string) {
  return value.replace(/[\r\n]+/g, " ").replace(/\s+/g, " ").trim()
}

function description(value: string, fallback: string) {
  return truncate(clean(stripHtml(value)) || fallback, 240)
}

function entry(label: string, url: string, summary: string) {
  return `- [${clean(label).replace(/[\[\]]/g, "")}](${url}): ${summary}`
}

export async function GET() {
  const baseUrl = await getSiteUrl()
  const [settings, collections, products, pages] = await Promise.all([
    getCompanySettings(),
    getCollections(),
    getAllProducts(),
    getPublishedPages(),
  ])

  const publicPages = pages.filter((page) => !page.isHomePage)
  const lines = [
    `# ${clean(settings.name)}`,
    "",
    `> ${description(settings.description, `Online store for ${settings.name}.`)}`,
    "",
    `Canonical site: ${baseUrl}`,
    `Primary language: ${settings.defaultLanguage}`,
    `Currency: ${settings.currency}`,
    "",
    "## Main pages",
    "",
    entry("Home", `${baseUrl}/`, description(settings.description, `${settings.name} homepage.`)),
    entry("Shop", `${baseUrl}/shop`, `Browse all products from ${clean(settings.name)}.`),
    entry("Sitemap", `${baseUrl}/sitemap.xml`, "Index of public pages, collections, and products."),
  ]

  if (publicPages.length > 0) {
    lines.push(
      "",
      "## Information pages",
      "",
      ...publicPages.map((page) =>
        entry(page.title, `${baseUrl}/${page.slug}`, description(page.heroDescription, `${page.title} information.`))
      )
    )
  }

  if (collections.length > 0) {
    lines.push(
      "",
      "## Collections",
      "",
      ...collections.map((collection) =>
        entry(
          collection.title,
          `${baseUrl}/collections/${collection.slug}`,
          description(collection.description || collection.subtitle, `${collection.count} products in this collection.`)
        )
      )
    )
  }

  if (products.length > 0) {
    lines.push(
      "",
      "## Products",
      "",
      ...products.map((product) =>
        entry(
          product.name,
          `${baseUrl}/shop/${product.slug}`,
          description(product.seoDescription || product.description, `${product.name} product page.`)
        )
      )
    )
  }

  lines.push("")

  return new Response(lines.join("\n"), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
    },
  })
}
