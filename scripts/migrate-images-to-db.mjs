import { randomUUID } from "node:crypto"
import fs from "node:fs/promises"
import path from "node:path"
import process from "node:process"
import { Pool } from "pg"

const IMAGE_PREFIX = "/images/"

function getMimeType(filePath) {
  const ext = path.extname(filePath).toLowerCase()
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg"
  if (ext === ".png") return "image/png"
  if (ext === ".webp") return "image/webp"
  if (ext === ".gif") return "image/gif"
  return "application/octet-stream"
}

function getLocalPublicPath(imageRef) {
  const clean = imageRef.startsWith("/") ? imageRef.slice(1) : imageRef
  return path.join(process.cwd(), "public", clean)
}

async function uploadImageFromPublic(pool, imageRef, cache) {
  if (cache.has(imageRef)) return cache.get(imageRef)

  const localPath = getLocalPublicPath(imageRef)
  const buffer = await fs.readFile(localPath)
  const imageId = randomUUID()
  await pool.query(
    `INSERT INTO uploaded_images (id, content_type, data)
     VALUES ($1, $2, $3)`,
    [imageId, getMimeType(localPath), buffer]
  )
  cache.set(imageRef, imageId)
  return imageId
}

async function main() {
  const databaseUrl = process.env.DATABASE_URL
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is not set")
  }

  const pool = new Pool({
    connectionString: databaseUrl,
    ssl: databaseUrl.includes("localhost") ? false : { rejectUnauthorized: false },
  })

  const cache = new Map()
  let migratedCollectionCount = 0
  let migratedProductRefs = 0

  try {
    const collectionRows = await pool.query(
      `SELECT id, image
       FROM collections
       WHERE image LIKE $1`,
      [`${IMAGE_PREFIX}%`]
    )

    for (const row of collectionRows.rows) {
      const imageId = await uploadImageFromPublic(pool, row.image, cache)
      await pool.query(`UPDATE collections SET image = $2 WHERE id = $1`, [row.id, imageId])
      migratedCollectionCount += 1
    }

    const productRows = await pool.query(`SELECT id, images FROM products`)
    for (const row of productRows.rows) {
      const original = Array.isArray(row.images) ? row.images : []
      let changed = false
      const mapped = []

      for (const imageRef of original) {
        if (typeof imageRef === "string" && imageRef.startsWith(IMAGE_PREFIX)) {
          const imageId = await uploadImageFromPublic(pool, imageRef, cache)
          mapped.push(imageId)
          changed = true
          migratedProductRefs += 1
        } else {
          mapped.push(imageRef)
        }
      }

      if (changed) {
        await pool.query(`UPDATE products SET images = $2::text[] WHERE id = $1`, [row.id, mapped])
      }
    }

    console.log(`Migrated collections: ${migratedCollectionCount}`)
    console.log(`Migrated product image refs: ${migratedProductRefs}`)
    console.log(`Uploaded unique images: ${cache.size}`)
  } finally {
    await pool.end()
  }
}

main().catch((error) => {
  console.error(error.message)
  process.exit(1)
})
