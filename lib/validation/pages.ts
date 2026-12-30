import { z } from "zod"
import { sanitizeHtml } from "@/lib/sanitize-html"
import { slugify } from "@/lib/utils"

export const pageInputSchema = z.object({
  id: z.string().uuid().optional(),
  slug: z.string().trim().min(1, "Slug is required"),
  title: z.string().trim().min(1, "Title is required"),
  heroImage: z.string().optional().default(""),
  heroDescription: z.string().optional().default(""),
  content: z.string().trim().min(1, "Content is required"),
  isFullWidth: z.boolean().default(false),
  showHero: z.boolean().default(true),
  isPublished: z.boolean().default(false),
  isHomePage: z.boolean().default(false),
})

export function normalizePageInput(raw: unknown) {
  const payload = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>
  const rawTitle = typeof payload.title === "string" ? payload.title : ""
  const title = rawTitle.trim()
  const rawSlug = typeof payload.slug === "string" ? payload.slug : ""
  const slug = rawSlug.trim() || slugify(title)
  const content =
    typeof payload.content === "string" && payload.content.trim()
      ? sanitizeHtml(payload.content)
      : "<p></p>"

  return {
    ...payload,
    title,
    slug,
    heroImage: typeof payload.heroImage === "string" ? payload.heroImage : "",
    heroDescription: typeof payload.heroDescription === "string" ? payload.heroDescription : "",
    content,
    isHomePage: Boolean(payload.isHomePage),
  }
}
