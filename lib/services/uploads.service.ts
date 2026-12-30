import "server-only"

import { query } from "@/lib/db"
import { extractImageId } from "@/lib/services/shared/image-refs"

type UploadedImageAssetRow = {
  id: string
  name: string
  content_type: string
  data: Buffer
}

export type UploadedImageAsset = {
  id: string
  name: string
  contentType: string
  data: Buffer
}

export type UploadedImageMutationResult = {
  id: string
  url: string
  name: string
  width: number
  height: number
}

export async function getUploadedImageAsset(id: string): Promise<UploadedImageAsset | null> {
  const result = await query<UploadedImageAssetRow>(
    `SELECT id, name, content_type, data
     FROM uploaded_images
     WHERE id = $1
     LIMIT 1`,
    [id]
  )

  const row = result.rows[0]
  if (!row) return null

  return {
    id: row.id,
    name: row.name,
    contentType: row.content_type,
    data: row.data,
  }
}

type UploadedImageListRow = {
  id: string
  name: string
  width: number
  height: number
  created_at: string
}

export type UploadedImageListItem = {
  id: string
  url: string
  name: string
  width: number
  height: number
  createdAt: string
}

export async function getUploadedImageVersions(values: string[]) {
  const ids = Array.from(new Set(values.map(extractImageId).filter((id): id is string => Boolean(id))))
  if (ids.length === 0) return new Map<string, string>()
  const result = await query<{ id: string; created_at: string }>(
    `SELECT id, created_at FROM uploaded_images WHERE id = ANY($1::uuid[])`,
    [ids]
  )
  return new Map(result.rows.map((row) => [row.id.toLowerCase(), new Date(row.created_at).getTime().toString(36)]))
}

function buildUploadedImageUrl(id: string, version: string) {
  return `/api/uploads/${id}?v=${encodeURIComponent(version)}`
}

export async function getUploadedImageList(limit = 120): Promise<UploadedImageListItem[]> {
  const result = await query<UploadedImageListRow>(
    `SELECT id, name, width, height, created_at
     FROM uploaded_images
     ORDER BY created_at DESC
     LIMIT $1`,
    [limit]
  )

  return result.rows.map((row) => ({
    id: row.id,
    url: buildUploadedImageUrl(row.id, row.created_at),
    name: row.name || "Image",
    width: row.width ?? 0,
    height: row.height ?? 0,
    createdAt: row.created_at,
  }))
}

export async function getUploadedImageListItem(id: string): Promise<UploadedImageListItem | null> {
  const result = await query<UploadedImageListRow>(
    `SELECT id, name, width, height, created_at
     FROM uploaded_images
     WHERE id = $1
     LIMIT 1`,
    [id]
  )

  const row = result.rows[0]
  if (!row) return null

  return {
    id: row.id,
    url: buildUploadedImageUrl(row.id, row.created_at),
    name: row.name || "Image",
    width: row.width ?? 0,
    height: row.height ?? 0,
    createdAt: row.created_at,
  }
}

export async function getCompanyFaviconAsset(): Promise<UploadedImageAsset | null> {
  const result = await query<UploadedImageAssetRow>(
    `SELECT ui.id, ui.name, ui.content_type, ui.data
     FROM company c
     JOIN uploaded_images ui ON ui.id = c.favicon_image_id
     WHERE c.favicon_image_id IS NOT NULL
     ORDER BY c.updated_at DESC
     LIMIT 1`
  )

  const row = result.rows[0]
  if (!row) return null

  return {
    id: row.id,
    name: row.name,
    contentType: row.content_type,
    data: row.data,
  }
}

export async function createUploadedImage(input: {
  id: string
  name: string
  contentType: string
  width: number
  height: number
  data: Buffer
}): Promise<UploadedImageMutationResult> {
  await query(
    `INSERT INTO uploaded_images (id, name, content_type, width, height, data)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [input.id, input.name, input.contentType, input.width, input.height, input.data]
  )

  return {
    id: input.id,
    url: `/api/uploads/${input.id}`,
    name: input.name,
    width: input.width,
    height: input.height,
  }
}

export async function replaceUploadedImage(input: {
  id: string
  name: string
  contentType: string
  width: number
  height: number
  data: Buffer
}): Promise<UploadedImageMutationResult | null> {
  const updateResult = await query<{ id: string }>(
    `UPDATE uploaded_images
     SET name = $2,
         content_type = $3,
         width = $4,
         height = $5,
         data = $6,
         created_at = NOW()
     WHERE id = $1
     RETURNING id`,
    [input.id, input.name, input.contentType, input.width, input.height, input.data]
  )

  if (!updateResult.rows[0]) return null

  return {
    id: input.id,
    url: buildUploadedImageUrl(input.id, new Date().toISOString()),
    name: input.name,
    width: input.width,
    height: input.height,
  }
}

export async function renameUploadedImage(id: string, name: string): Promise<boolean> {
  const updateResult = await query<{ id: string }>(
    `UPDATE uploaded_images
     SET name = $2,
         created_at = NOW()
     WHERE id = $1
     RETURNING id`,
    [id, name]
  )

  return Boolean(updateResult.rows[0])
}

function getReferenceCandidates(id: string) {
  return [id, `/api/uploads/${id}`]
}

export async function deleteUploadedImageAndDetach(id: string): Promise<void> {
  const candidates = getReferenceCandidates(id)

  await query(
    `UPDATE products p
     SET images = CASE
       WHEN cardinality(filtered.filtered_images) > 0 THEN filtered.filtered_images
       ELSE ARRAY['/images/product-1.jpg']::text[]
     END,
         image_alts = CASE
       WHEN cardinality(filtered.filtered_images) > 0 THEN filtered.filtered_alts
       ELSE ARRAY[p.name]::text[]
     END
     FROM (
       SELECT
         p0.id,
         COALESCE(
           (
             SELECT array_agg(t.img ORDER BY t.ord)
             FROM unnest(p0.images) WITH ORDINALITY AS t(img, ord)
             WHERE NOT (t.img = ANY($1::text[]))
           ),
           ARRAY[]::text[]
         ) AS filtered_images,
         COALESCE(
           (
             SELECT array_agg(a.alt ORDER BY a.ord)
             FROM unnest(COALESCE(p0.image_alts, ARRAY[]::text[])) WITH ORDINALITY AS a(alt, ord)
             WHERE a.ord = ANY(
               COALESCE(
                 (
                   SELECT array_agg(t2.ord)
                   FROM unnest(p0.images) WITH ORDINALITY AS t2(img, ord)
                   WHERE NOT (t2.img = ANY($1::text[]))
                 ),
                 ARRAY[]::bigint[]
               )
             )
           ),
           ARRAY[]::text[]
         ) AS filtered_alts
       FROM products p0
     ) AS filtered
     WHERE p.id = filtered.id
       AND EXISTS (
         SELECT 1
         FROM unnest(p.images) AS img
         WHERE img = ANY($1::text[])
       )`,
    [candidates]
  )

  await query(
    `UPDATE collections
     SET image = '/images/collection-1.jpg',
         updated_at = NOW()
     WHERE image = ANY($1::text[])`,
    [candidates]
  )

  await query(`DELETE FROM uploaded_images WHERE id = $1`, [id])
}
