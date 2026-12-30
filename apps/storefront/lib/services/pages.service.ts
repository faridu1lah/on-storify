import "server-only"

import { query } from "@/lib/db"
import { extractImageId, toPublicImageUrl, toStoredImageRef, toVersionedPublicImageUrl, versionImageReferences } from "@/lib/services/shared/image-refs"
import { getUploadedImageVersions } from "@/lib/services/uploads.service"

type CustomPageRow = {
  id: string
  slug: string
  title: string
  hero_image: string
  hero_description: string
  content: string
  is_full_width: boolean
  show_hero: boolean
  is_published: boolean
  is_home_page: boolean
  updated_at: string
  created_at?: string
}

export type CustomPage = {
  id: string
  slug: string
  title: string
  heroImage: string
  heroDescription: string
  content: string
  isFullWidth: boolean
  showHero: boolean
  isPublished: boolean
  isHomePage: boolean
  updatedAt: string
  createdAt?: string
}

async function rowToPage(row: CustomPageRow): Promise<CustomPage> {
  const refs = [
    row.hero_image,
    ...Array.from(row.content.matchAll(/\/api\/uploads\/([0-9a-f-]{36})/gi), (match) => match[0]),
    ...Array.from(row.content.matchAll(/%2fapi%2fuploads%2f([0-9a-f-]{36})/gi), (match) => `/api/uploads/${match[1]}`),
  ]
  const versions = await getUploadedImageVersions(refs)
  const heroId = extractImageId(row.hero_image)
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    heroImage: row.hero_image ? (heroId ? toVersionedPublicImageUrl(row.hero_image, versions.get(heroId.toLowerCase())) : toPublicImageUrl(row.hero_image)) : "",
    heroDescription: row.hero_description,
    content: versionImageReferences(row.content, versions),
    isFullWidth: row.is_full_width,
    showHero: row.show_hero,
    isPublished: row.is_published,
    isHomePage: row.is_home_page,
    updatedAt: row.updated_at,
    createdAt: row.created_at,
  }
}

export type CustomPageInput = {
  id?: string
  slug: string
  title: string
  heroImage?: string
  heroDescription?: string
  content: string
  isFullWidth: boolean
  showHero: boolean
  isPublished: boolean
  isHomePage?: boolean
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;")
}

function encodeBlockValues(values: Record<string, string>) {
  return encodeURIComponent(JSON.stringify(values))
}

function buildPageBlock(blockId: string, values: Record<string, string>) {
  return `<section data-page-block="${escapeHtml(blockId)}" data-page-block-values="${escapeHtml(encodeBlockValues(values))}"></section>`
}

function buildStarterHomePageTemplates(): CustomPageInput[] {
  return [
    {
      slug: "classic-home",
      title: "Classic Home",
      heroImage: "",
      heroDescription: "",
      content: [
        buildPageBlock("home-hero", {
          backgroundImage: "/images/collection-wedding.jpg",
          backgroundAlt: "Elegant Afghan and Desi dress with intricate embroidery",
          eyebrow: "Afghan & Desi Fashion",
          title: "Wear Your Culture with Elegance",
          description: "Preserving the beauty of traditional craftsmanship while redefining it for today's generation.",
          primaryButtonLabel: "Explore Collection",
          primaryButtonUrl: "/shop",
          secondaryButtonLabel: "Our Story",
          secondaryButtonUrl: "/about",
          showScrollIndicator: "true",
        }),
        buildPageBlock("home-marquee-banner", {
          items: "Handcrafted with Love\nTraditional Afghan Embroidery\nFree Worldwide Shipping\nPremium Fabrics\nCelebrating Heritage\nMade with Pride",
        }),
        buildPageBlock("home-collections", {}),
        buildPageBlock("home-featured-products", {}),
        buildPageBlock("home-about", {
          imageSrc: "/images/about-craft.jpg",
          imageAlt: "Traditional Afghan embroidery craftsmanship",
          eyebrow: "Our Story",
          title: "Where Tradition Finds Its Future",
          bodyOne: "This store is built to celebrate craftsmanship, identity, and thoughtful design through pieces that feel timeless and personal.",
          bodyTwo: "Blending tradition with contemporary style, our pieces let you wear your culture with elegance, wherever you are in the world.",
          valueOneTitle: "Heritage",
          valueOneDescription: "Every stitch carries generations of Afghan artistry and tradition.",
          valueTwoTitle: "Craftsmanship",
          valueTwoDescription: "Handcrafted with precision, using techniques passed down through centuries.",
          valueThreeTitle: "Identity",
          valueThreeDescription: "Designs that celebrate who you are and where you come from.",
          buttonLabel: "Learn More",
          buttonUrl: "/about",
        }),
        buildPageBlock("home-testimonials", {
          eyebrow: "Testimonials",
          title: "Worn with Pride",
          testimonialOneName: "Farida Ahmadi",
          testimonialOneLocation: "The Hague, Netherlands",
          testimonialOneText: "The craftsmanship is absolutely breathtaking. I wore the dress to a wedding and received countless compliments.",
          testimonialTwoName: "Ahmad Karimi",
          testimonialTwoLocation: "Antwerp, Belgium",
          testimonialTwoText: "Finally, a brand that understands how to blend our traditions with modern style.",
          testimonialThreeName: "Mariam Noori",
          testimonialThreeLocation: "Amsterdam, Netherlands",
          testimonialThreeText: "My bridal outfit was the highlight of my wedding. The intricate embroidery exceeded every expectation.",
        }),
        buildPageBlock("home-newsletter", {
          eyebrow: "Stay Connected",
          title: "Join the Shop List",
          description: "Be the first to discover new collections, exclusive offers, and stories of our heritage.",
          buttonLabel: "Subscribe",
          disclaimer: "No spam, ever. Unsubscribe anytime.",
        }),
      ].join(""),
      isFullWidth: true,
      showHero: false,
      isPublished: true,
      isHomePage: false,
    },
    {
      slug: "editorial-home",
      title: "Editorial Home",
      heroImage: "",
      heroDescription: "",
      content: [
        buildPageBlock("editorial-hero", {
          image: "/images/collection-wedding.jpg",
          imageAlt: "Elegant Afghan dress portrait",
          eyebrow: "New Season",
          title: "A clean, modern hero for more minimal pages.",
          description: "Use a simple composition with strong typography, one image, and clear actions.",
          detailTitle: "Minimal by design",
          detailText: "A quieter hero style that feels lighter and more contemporary.",
          primaryButtonLabel: "Explore Collection",
          primaryButtonUrl: "/shop",
          secondaryButtonLabel: "Read More",
          secondaryButtonUrl: "/about",
        }),
        buildPageBlock("featured-showcase-grid", {
          eyebrow: "Featured",
          title: "New Arrivals",
          buttonLabel: "View All Products",
          buttonUrl: "/shop",
          collectionSlug: "",
          productCount: "4",
        }),
        buildPageBlock("home-about", {
          imageSrc: "/images/about-craft.jpg",
          imageAlt: "Traditional Afghan embroidery craftsmanship",
          eyebrow: "Craftsmanship",
          title: "Designed with more quiet confidence.",
          bodyOne: "A more editorial homepage template for brands that want a calmer, more refined introduction.",
          bodyTwo: "Mix strong product imagery with clean typography and simpler section pacing.",
          valueOneTitle: "Refined",
          valueOneDescription: "Cleaner spacing and calmer hierarchy.",
          valueTwoTitle: "Focused",
          valueTwoDescription: "A strong story without excess decoration.",
          valueThreeTitle: "Flexible",
          valueThreeDescription: "Easy to adapt for launches and campaigns.",
          buttonLabel: "Our Story",
          buttonUrl: "/about",
        }),
        buildPageBlock("home-newsletter", {
          eyebrow: "Newsletter",
          title: "Stay Close To New Drops",
          description: "Be the first to discover new collections, exclusive offers, and stories of our heritage.",
          buttonLabel: "Subscribe",
          disclaimer: "No spam, ever. Unsubscribe anytime.",
        }),
      ].join(""),
      isFullWidth: true,
      showHero: false,
      isPublished: false,
      isHomePage: false,
    },
    {
      slug: "brand-story-home",
      title: "Brand Story Home",
      heroImage: "",
      heroDescription: "",
      content: [
        buildPageBlock("text-section", {
          align: "center",
          width: "wide",
          content:
            "<h1>Built for brands that want a story-first homepage.</h1><p>Lead with a clear message, then guide customers into collections, featured pieces, and contact.</p>",
        }),
        buildPageBlock("home-collections", {}),
        buildPageBlock("featured-showcase-grid", {
          eyebrow: "Highlights",
          title: "Pieces To Start With",
          buttonLabel: "Shop All",
          buttonUrl: "/shop",
          collectionSlug: "",
          productCount: "3",
        }),
        buildPageBlock("contact-section", {
          eyebrow: "Need Help",
          title: "Talk to our team.",
          description: "Use this homepage template when you want to combine storytelling with direct customer support.",
          detailsEyebrow: "Contact Details",
          detailsTitle: "Questions before ordering?",
          detailsDescription: "Use the contact form for sizing, delivery, or custom requests.",
          contactEmail: "hello@example.com",
          contactPhone: "+31 6 12345678",
          contactAddress: "Your showroom address\nCity, Country",
          contactHours: "Mon - Fri: 09:00 - 17:00",
          formEyebrow: "Send a Message",
          formTitle: "Tell us what you need.",
          submitLabel: "Send Message",
        }),
      ].join(""),
      isFullWidth: true,
      showHero: false,
      isPublished: false,
      isHomePage: false,
    },
  ]
}

export async function getPublishedPageBySlug(slug: string): Promise<CustomPage | null> {
  const result = await query<CustomPageRow>(
    `SELECT id, slug, title, hero_image, hero_description, content, is_full_width, show_hero, is_published, is_home_page, updated_at
     FROM custom_pages
     WHERE slug = $1 AND is_published = TRUE
     LIMIT 1`,
    [slug]
  )

  const row = result.rows[0]
  return row ? await rowToPage(row) : null
}

export async function getPublishedPages(): Promise<CustomPage[]> {
  const result = await query<CustomPageRow>(
    `SELECT id, slug, title, hero_image, hero_description, content, is_full_width, show_hero, is_published, is_home_page, updated_at
     FROM custom_pages
     WHERE is_published = TRUE
     ORDER BY is_home_page DESC, updated_at DESC`
  )

  return Promise.all(result.rows.map(rowToPage))
}

export async function getAdminPages(): Promise<CustomPage[]> {
  const result = await query<CustomPageRow>(
    `SELECT id, slug, title, hero_image, hero_description, content, is_full_width, show_hero, is_published, is_home_page, created_at, updated_at
     FROM custom_pages
     ORDER BY is_home_page DESC, updated_at DESC`
  )

  return Promise.all(result.rows.map(rowToPage))
}

export async function getAdminPageById(id: string): Promise<CustomPage | null> {
  const result = await query<CustomPageRow>(
    `SELECT id, slug, title, hero_image, hero_description, content, is_full_width, show_hero, is_published, is_home_page, created_at, updated_at
     FROM custom_pages
     WHERE id = $1
     LIMIT 1`,
    [id]
  )

  return result.rows[0] ? await rowToPage(result.rows[0]) : null
}

export async function getActiveHomePage(): Promise<CustomPage | null> {
  let result = await query<CustomPageRow>(
    `SELECT id, slug, title, hero_image, hero_description, content, is_full_width, show_hero, is_published, is_home_page, updated_at
     FROM custom_pages
     WHERE is_home_page = TRUE AND is_published = TRUE
     ORDER BY updated_at DESC
     LIMIT 1`
  )

  if (result.rows[0]) return await rowToPage(result.rows[0])

  result = await query<CustomPageRow>(
    `UPDATE custom_pages
     SET is_home_page = TRUE,
         updated_at = NOW()
     WHERE id = (
       SELECT id
       FROM custom_pages
       WHERE is_published = TRUE
       ORDER BY slug = 'classic-home' DESC, updated_at DESC
       LIMIT 1
     )
     RETURNING id, slug, title, hero_image, hero_description, content, is_full_width, show_hero, is_published, is_home_page, updated_at`
  )

  return result.rows[0] ? await rowToPage(result.rows[0]) : null
}

export async function setActiveHomePage(pageId: string): Promise<void> {
  await query(`UPDATE custom_pages SET is_home_page = FALSE WHERE is_home_page = TRUE`)
  await query(
    `UPDATE custom_pages
     SET is_home_page = TRUE,
         is_published = TRUE,
         updated_at = NOW()
     WHERE id = $1`,
    [pageId]
  )
}

export async function ensureSeededHomePages(): Promise<CustomPage[]> {
  for (const template of buildStarterHomePageTemplates()) {
    const existing = await query<{ id: string }>(
      `SELECT id FROM custom_pages WHERE slug = $1 LIMIT 1`,
      [template.slug.trim()]
    )

    if (existing.rows[0]) continue

    await query(
      `INSERT INTO custom_pages (slug, title, hero_image, hero_description, content, is_full_width, show_hero, is_published, is_home_page)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, FALSE)`,
      [
        template.slug.trim(),
        template.title.trim(),
        template.heroImage ? toStoredImageRef(template.heroImage) : "",
        template.heroDescription?.trim() || "",
        template.content,
        template.isFullWidth,
        template.showHero,
        template.isPublished,
      ]
    )
  }

  return getAdminPages()
}

export async function createCustomPage(input: CustomPageInput): Promise<string> {
  const result = await query<{ id: string }>(
    `INSERT INTO custom_pages (slug, title, hero_image, hero_description, content, is_full_width, show_hero, is_published, is_home_page)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     RETURNING id`,
    [
      input.slug.trim(),
      input.title.trim(),
      input.heroImage ? toStoredImageRef(input.heroImage) : "",
      input.heroDescription?.trim() || "",
      input.content,
      input.isFullWidth,
      input.showHero,
      input.isPublished,
      input.isHomePage ?? false,
    ]
  )

  if (input.isHomePage) {
    await setActiveHomePage(result.rows[0].id)
  }

  return result.rows[0].id
}

export async function updateCustomPage(input: CustomPageInput & { id: string }): Promise<void> {
  await query(
    `UPDATE custom_pages
     SET slug = $2,
         title = $3,
         hero_image = $4,
         hero_description = $5,
         content = $6,
         is_full_width = $7,
         show_hero = $8,
         is_published = $9,
         is_home_page = $10,
         updated_at = NOW()
     WHERE id = $1`,
    [
      input.id,
      input.slug.trim(),
      input.title.trim(),
      input.heroImage ? toStoredImageRef(input.heroImage) : "",
      input.heroDescription?.trim() || "",
      input.content,
      input.isFullWidth,
      input.showHero,
      input.isPublished,
      input.isHomePage ?? false,
    ]
  )

  if (input.isHomePage) {
    await setActiveHomePage(input.id)
  }
}

export async function deleteCustomPage(id: string): Promise<void> {
  await query(`DELETE FROM custom_pages WHERE id = $1`, [id])
}
