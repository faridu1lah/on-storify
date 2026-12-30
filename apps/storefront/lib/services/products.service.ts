import "server-only"

import { randomUUID } from "node:crypto"
import { getPool, query } from "@/lib/db"
import type { Product } from "@/lib/types"
import { extractImageId, toPublicImageUrl, toStoredImageRef, toVersionedPublicImageUrl } from "@/lib/services/shared/image-refs"
import { getUploadedImageVersions } from "@/lib/services/uploads.service"
import { getProductOptions } from "@/lib/services/product-options.service"

export interface ProductRow {
  id: string
  updated_at?: string
  slug: string
  name: string
  sku: string | null
  price: number
  stock: number
  original_price: number | null
  collection_slug: string
  images: string[]
  image_alts?: string[] | null
  tags: string[] | null
  variants?: Product["variants"]
  description: string
  seo_title: string | null
  seo_description: string | null
  details: Product["details"]
  is_featured: boolean
  is_new: boolean
  is_bestseller: boolean
  rating_average?: number
  review_count?: number
}

export interface ProductSeoEntry {
  slug: string
  updatedAt: string
}

export function rowToProduct(row: ProductRow, versions = new Map<string, string>()): Product {
  const mappedImages = row.images.map((image) => {
    const id = extractImageId(image)
    return id ? toVersionedPublicImageUrl(image, versions.get(id.toLowerCase())) : toPublicImageUrl(image)
  })
  const mappedImageAlts = mappedImages.map((_, index) =>
    row.image_alts?.[index]?.trim() || `${row.name} product image ${index + 1}`
  )
  const mappedTags = row.tags ?? []

  return {
    id: row.id,
    updatedAt: row.updated_at,
    slug: row.slug,
    name: row.name,
    sku: row.sku || undefined,
    price: Number(row.price),
    stock: row.stock,
    originalPrice: row.original_price != null ? Number(row.original_price) : undefined,
    collectionSlug: row.collection_slug,
    images: mappedImages,
    imageAlts: mappedImageAlts,
    tags: mappedTags,
    variants: row.variants ?? [],
    description: row.description,
    seoTitle: row.seo_title || undefined,
    seoDescription: row.seo_description || undefined,
    details: row.details,
    isFeatured: row.is_featured,
    isNew: row.is_new,
    isBestseller: row.is_bestseller,
    ratingAverage: Number(row.rating_average ?? 0),
    reviewCount: Number(row.review_count ?? 0),
  }
}

export async function rowsToProducts(rows: ProductRow[]) {
  const optionsPromise = getProductOptions()
  const ratingsPromise = rows.length
    ? query<{ product_id: string; rating_average: number; review_count: number }>(
        `SELECT product_id, AVG(rating)::float AS rating_average, COUNT(*)::int AS review_count
         FROM product_reviews WHERE status='approved' AND product_id=ANY($1::uuid[]) GROUP BY product_id`,
        [rows.map((row) => row.id)]
      )
    : Promise.resolve({ rows: [] as { product_id: string; rating_average: number; review_count: number }[] })
  if (rows.length) {
    const variants = await query<{id:string;product_id:string;option_values:Record<string,string>;sku:string|null;price:number;stock:number}>(
      `SELECT id,product_id,option_values,sku,price,stock FROM product_variants WHERE product_id=ANY($1::uuid[]) ORDER BY created_at`, [rows.map((row) => row.id)])
    rows.forEach((row) => { row.variants = variants.rows.filter((v) => v.product_id === row.id).map((v) => ({id:v.id,optionValues:v.option_values,sku:v.sku ?? "",price:Number(v.price),stock:v.stock})) })
  }
  const [versions, options, ratings] = await Promise.all([
    getUploadedImageVersions(rows.flatMap((row) => row.images)),
    optionsPromise,
    ratingsPromise,
  ])
  const ratingsByProduct = new Map(ratings.rows.map((rating) => [rating.product_id, rating]))
  rows.forEach((row) => {
    const rating = ratingsByProduct.get(row.id)
    row.rating_average = rating?.rating_average ?? 0
    row.review_count = rating?.review_count ?? 0
  })
  return rows.map((row) => ({ ...rowToProduct(row, versions), options }))
}

export async function getAllProducts(): Promise<Product[]> {
  const result = await query<ProductRow>(`SELECT * FROM products ORDER BY created_at DESC`)
  return rowsToProducts(result.rows)
}

export async function searchProducts(searchTerm: string, limit = 8): Promise<Product[]> {
  const phrase = searchTerm.trim().toLowerCase()
  if (!phrase) return []
  const result = await query<ProductRow>(
    `WITH searchable AS (
       SELECT p.*, lower(p.name) AS title, lower(replace(collection_slug, '-', ' ')) AS collection,
              lower(array_to_string(tags, ' ')) AS keywords,
              lower(concat_ws(' ', name, replace(collection_slug, '-', ' '), array_to_string(tags, ' '), description,
                (SELECT string_agg(concat_ws(' ', d->>'label', d->>'content'), ' ') FROM jsonb_array_elements(details) d),
                (SELECT string_agg(opt.value, ' ') FROM product_variants v
                 CROSS JOIN LATERAL jsonb_each_text(v.option_values) opt WHERE v.product_id = p.id)
              )) AS haystack
       FROM products p
     )
     SELECT * FROM searchable
     WHERE NOT EXISTS (SELECT 1 FROM unnest($2::text[]) term WHERE strpos(haystack, term) = 0)
     ORDER BY ((title = $1)::int * 200 + starts_with(title, $1)::int * 120 +
               (strpos(title, $1) > 0)::int * 80 + (strpos(collection, $1) > 0)::int * 40 +
               (strpos(keywords, $1) > 0)::int * 30 + is_featured::int * 20 +
               is_bestseller::int * 16 + is_new::int * 12 + (stock > 0)::int * 8) DESC,
              is_featured DESC, name, id
     LIMIT $3`,
    [phrase, phrase.split(/\s+/), Math.trunc(limit)]
  )
  return rowsToProducts(result.rows)
}

export async function getSuggestedProducts(limit = 6): Promise<Product[]> {
  const result = await query<ProductRow>(
    `SELECT * FROM products
     ORDER BY (is_featured::int * 4 + is_bestseller::int * 3 + is_new::int * 2 + (stock > 0)::int) DESC, name, id
     LIMIT $1`,
    [Math.trunc(limit)]
  )
  return rowsToProducts(result.rows)
}

export async function getFeaturedProducts(): Promise<Product[]> {
  const result = await query<ProductRow>(`SELECT * FROM products WHERE is_featured = true ORDER BY created_at DESC`)
  return rowsToProducts(result.rows)
}

export async function getProductBySlug(slug: string): Promise<Product | null> {
  const result = await query<ProductRow>(`SELECT * FROM products WHERE slug = $1 LIMIT 1`, [slug])
  return result.rows[0] ? (await rowsToProducts([result.rows[0]]))[0] : null
}

export async function getProductById(id: string): Promise<Product | null> {
  const result = await query<ProductRow>(`SELECT * FROM products WHERE id = $1 LIMIT 1`, [id])
  return result.rows[0] ? (await rowsToProducts([result.rows[0]]))[0] : null
}

export async function getProductsByCollection(collectionSlug: string): Promise<Product[]> {
  const result = await query<ProductRow>(`SELECT * FROM products WHERE collection_slug = $1 ORDER BY created_at DESC`, [collectionSlug])
  return rowsToProducts(result.rows)
}

export async function getRelatedProducts(product: Product, limit = 4): Promise<Product[]> {
  const result = await query<ProductRow>(
    `SELECT * FROM products WHERE id != $1 AND collection_slug = $2 ORDER BY created_at DESC LIMIT $3`,
    [product.id, product.collectionSlug, limit]
  )
  return rowsToProducts(result.rows)
}

export async function getProductSeoEntries(): Promise<ProductSeoEntry[]> {
  const result = await query<{ slug: string; updated_at: string }>(
    `SELECT slug, updated_at
     FROM products
     ORDER BY updated_at DESC`
  )

  return result.rows.map((row) => ({
    slug: row.slug,
    updatedAt: row.updated_at,
  }))
}

export async function createProduct(input: Omit<Product, "id"> & { id?: string }) {
  const id = input.id || randomUUID()
  await query(
    `INSERT INTO products (id,slug,name,sku,price,stock,original_price,collection_slug,images,image_alts,tags,description,seo_title,seo_description,details,is_featured,is_new,is_bestseller)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15::jsonb,$16,$17,$18)`,
    [id,input.slug,input.name,input.sku?.trim() || null,input.price,input.stock,input.originalPrice ?? null,input.collectionSlug,input.images.map(toStoredImageRef),input.imageAlts,input.tags,input.description,input.seoTitle?.trim() || null,input.seoDescription?.trim() || null,JSON.stringify(input.details),input.isFeatured,input.isNew,input.isBestseller]
  )
  for (const variant of input.variants) {
    await query(
      `INSERT INTO product_variants(id,product_id,option_values,sku,price,stock) VALUES($1,$2,$3::jsonb,$4,$5,$6)`,
      [variant.id || randomUUID(),id,JSON.stringify(variant.optionValues),variant.sku || null,variant.price,variant.stock]
    )
  }
  return id
}

export async function updateProduct(input: Product) {
  const client = await getPool().connect()
  try {
    await client.query("BEGIN")
    const stock = input.variants.length ? input.variants.reduce((total, item) => total + item.stock, 0) : input.stock
    await client.query("SELECT id FROM product_variants WHERE product_id=$1 ORDER BY id FOR UPDATE", [input.id])
    await client.query(
      `UPDATE products SET slug=$2,name=$3,sku=$4,price=$5,stock=$6,original_price=$7,collection_slug=$8,images=$9,image_alts=$10,tags=$11,description=$12,seo_title=$13,seo_description=$14,details=$15::jsonb,is_featured=$16,is_new=$17,is_bestseller=$18,updated_at=NOW() WHERE id=$1`,
      [input.id,input.slug,input.name,input.sku?.trim() || null,input.price,stock,input.originalPrice ?? null,input.collectionSlug,input.images.map(toStoredImageRef),input.imageAlts,input.tags,input.description,input.seoTitle?.trim() || null,input.seoDescription?.trim() || null,JSON.stringify(input.details),input.isFeatured,input.isNew,input.isBestseller]
    )
    // Keep existing IDs and their cart and order references intact.
    await client.query("DELETE FROM product_variants WHERE product_id=$1 AND NOT (id=ANY($2::uuid[]))",
      [input.id, input.variants.map(item => item.id).filter(Boolean)])
    for (const variant of input.variants) {
      const result = await client.query(
        `INSERT INTO product_variants(id,product_id,option_values,sku,price,stock)
         VALUES($1,$2,$3::jsonb,$4,$5,$6)
         ON CONFLICT (id) DO UPDATE SET option_values=EXCLUDED.option_values, sku=EXCLUDED.sku,
           price=EXCLUDED.price, stock=EXCLUDED.stock, updated_at=NOW()
         WHERE product_variants.product_id=EXCLUDED.product_id`,
        [variant.id || randomUUID(), input.id, JSON.stringify(variant.optionValues), variant.sku || null, variant.price, variant.stock]
      )
      if (!result.rowCount) throw new Error("Invalid variant")
    }
    await client.query("COMMIT")
  } catch (error) {
    await client.query("ROLLBACK")
    throw error
  } finally {
    client.release()
  }
}

export async function deleteProduct(productId: string) {
  await query(`DELETE FROM products WHERE id = $1`, [productId])
}
