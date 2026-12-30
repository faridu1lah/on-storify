import "server-only"

import { getPool, query } from "@/lib/db"
import type { Collection } from "@/lib/types"
import { extractImageId, toPublicImageUrl, toStoredImageRef, toVersionedPublicImageUrl } from "@/lib/services/shared/image-refs"
import { getUploadedImageVersions } from "@/lib/services/uploads.service"

interface CollectionRow {
  id: string
  slug: string
  title: string
  subtitle: string
  description: string
  image: string
  is_active: boolean
}

export interface CollectionSeoEntry {
  slug: string
  updatedAt: string
}

function rowToCollection(row: CollectionRow, count = 0, versions = new Map<string, string>()): Collection {
  const imageId = extractImageId(row.image)
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    subtitle: row.subtitle,
    description: row.description,
    image: imageId ? toVersionedPublicImageUrl(row.image, versions.get(imageId.toLowerCase())) : toPublicImageUrl(row.image),
    isActive: row.is_active,
    count,
  }
}

async function rowsToCollections(rows: CollectionRow[], counts = new Map<string, number>()) {
  const versions = await getUploadedImageVersions(rows.map((row) => row.image))
  return rows.map((row) => rowToCollection(row, counts.get(row.slug) ?? 0, versions))
}

export async function getCollections(): Promise<Collection[]> {
  const [collectionsResult, countResult] = await Promise.all([
    query<CollectionRow>(
      `SELECT id, slug, title, subtitle, description, image, is_active
       FROM collections
       WHERE is_active = true
       ORDER BY created_at DESC`
    ),
    query<{ collection_slug: string; count: string }>(
      `SELECT collection_slug, COUNT(*)::text AS count
       FROM products
       GROUP BY collection_slug`
    ),
  ])

  const counts = new Map(countResult.rows.map((row) => [row.collection_slug, Number(row.count)]))
  return rowsToCollections(collectionsResult.rows, counts)
}

export async function getCollectionBySlug(slug: string): Promise<Collection | null> {
  const result = await query<CollectionRow>(
    `SELECT id, slug, title, subtitle, description, image, is_active
     FROM collections
     WHERE slug = $1
     LIMIT 1`,
    [slug]
  )

  if (!result.rows[0]) return null

  const countResult = await query<{ count: string }>(`SELECT COUNT(*)::text AS count FROM products WHERE collection_slug = $1`, [slug])

  return (await rowsToCollections(result.rows, new Map([[slug, Number(countResult.rows[0]?.count ?? 0)]])))[0]
}

export async function getCollectionOptions() {
  const result = await query<Pick<Collection, "slug" | "title">>(
    "SELECT slug, title FROM collections ORDER BY title"
  )
  return result.rows
}

export async function getAdminCollections(): Promise<Collection[]> {
  const result = await query<CollectionRow>(
    `SELECT id, slug, title, subtitle, description, image, is_active
     FROM collections
     ORDER BY created_at DESC`
  )

  const countResult = await query<{ collection_slug: string; count: string }>(
    `SELECT collection_slug, COUNT(*)::text AS count
     FROM products
     GROUP BY collection_slug`
  )

  const counts = new Map(countResult.rows.map((row) => [row.collection_slug, Number(row.count)]))
  return rowsToCollections(result.rows, counts)
}

export async function getAdminCollectionById(id: string): Promise<Collection | null> {
  const result = await query<CollectionRow>(
    `SELECT id, slug, title, subtitle, description, image, is_active
     FROM collections
     WHERE id = $1
     LIMIT 1`,
    [id]
  )

  if (!result.rows[0]) return null

  const countResult = await query<{ count: string }>(
    `SELECT COUNT(*)::text AS count FROM products WHERE collection_slug = $1`,
    [result.rows[0].slug]
  )

  return (await rowsToCollections(result.rows, new Map([[result.rows[0].slug, Number(countResult.rows[0]?.count ?? 0)]])))[0]
}

export async function getCollectionSeoEntries(): Promise<CollectionSeoEntry[]> {
  const result = await query<{ slug: string; updated_at: string }>(
    `SELECT slug, updated_at
     FROM collections
     WHERE is_active = TRUE
     ORDER BY updated_at DESC`
  )

  return result.rows.map((row) => ({
    slug: row.slug,
    updatedAt: row.updated_at,
  }))
}

export async function createCollection(input: Omit<Collection, "id" | "count">) {
  await query(
    `INSERT INTO collections (slug, title, subtitle, description, image, is_active)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [input.slug, input.title, input.subtitle, input.description, toStoredImageRef(input.image), input.isActive ?? true]
  )
}

export async function updateCollection(input: Collection) {
  const client = await getPool().connect()
  try {
    await client.query("BEGIN")
    const existing = await client.query<{ slug: string }>(
      `SELECT slug FROM collections WHERE id = $1 FOR UPDATE`,
      [input.id]
    )
    const previousSlug = existing.rows[0]?.slug
    if (!previousSlug) throw new Error("Collection not found")

    await client.query(
      `UPDATE collections
       SET slug = $2,
           title = $3,
           subtitle = $4,
           description = $5,
           image = $6,
           is_active = $7,
           updated_at = NOW()
       WHERE id = $1`,
      [input.id, input.slug, input.title, input.subtitle, input.description, toStoredImageRef(input.image), input.isActive ?? true]
    )

    const products = previousSlug === input.slug
      ? { rowCount: 0 }
      : await client.query(
          `UPDATE products
           SET collection_slug = $2,
               updated_at = NOW()
           WHERE collection_slug = $1`,
          [previousSlug, input.slug]
        )

    await client.query("COMMIT")
    return products.rowCount ?? 0
  } catch (error) {
    await client.query("ROLLBACK")
    throw error
  } finally {
    client.release()
  }
}

export async function deleteCollection(collectionId: string) {
  const existing = await query<{ slug: string }>(`SELECT slug FROM collections WHERE id = $1 LIMIT 1`, [collectionId])
  const slug = existing.rows[0]?.slug
  if (!slug) return

  const usage = await query<{ count: string }>(`SELECT COUNT(*)::text AS count FROM products WHERE collection_slug = $1`, [slug])

  if (Number(usage.rows[0]?.count ?? 0) > 0) {
    throw new Error("Cannot delete collection with linked products")
  }

  await query(`DELETE FROM collections WHERE id = $1`, [collectionId])
}
