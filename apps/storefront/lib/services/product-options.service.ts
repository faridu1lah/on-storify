import "server-only"
import { randomUUID } from "node:crypto"
import { getPool, query } from "@/lib/db"
import type { ProductOption, ProductOptionType, ProductOptionValue } from "@/lib/types"

type OptionRow = { id: string; name: string; type: ProductOptionType }
type ValueRow = { id: string; option_id: string; label: string; color_code: string | null }

export async function getProductOptions(): Promise<ProductOption[]> {
  const [options, values] = await Promise.all([
    query<OptionRow>(`SELECT id,name,type FROM product_options ORDER BY name`),
    query<ValueRow>(`SELECT id,option_id,label,color_code FROM product_option_values ORDER BY option_id,position,label`),
  ])
  return options.rows.map((option) => ({
    ...option,
    values: values.rows
      .filter((value) => value.option_id === option.id)
      .map((value) => ({ id: value.id, label: value.label, colorCode: value.color_code ?? undefined })),
  }))
}

export async function saveProductOption(input: {
  id?: string
  name: string
  type: ProductOptionType
  values: ProductOptionValue[]
}) {
  const id = input.id || randomUUID()
  const client = await getPool().connect()
  try {
    await client.query("BEGIN")
    const existing = input.id
      ? await client.query<OptionRow>(`SELECT id,name,type FROM product_options WHERE id=$1`, [input.id])
      : null
    const existingValues = input.id
      ? await client.query<ValueRow>(`SELECT id,option_id,label,color_code FROM product_option_values WHERE option_id=$1`, [input.id])
      : null

    await client.query(
      `INSERT INTO product_options(id,name,type) VALUES($1,$2,$3)
       ON CONFLICT(id) DO UPDATE SET name=$2,type=$3,updated_at=NOW()`,
      [id, input.name, input.type]
    )

    const oldName = existing?.rows[0]?.name
    if (oldName && oldName !== input.name) {
      await client.query(
        `UPDATE product_variants
         SET option_values=(option_values-$1)||jsonb_build_object($2,option_values->$1),updated_at=NOW()
         WHERE option_values ? $1`,
        [oldName, input.name]
      )
    }

    for (const [position, value] of input.values.entries()) {
      const valueId = value.id || randomUUID()
      const previous = existingValues?.rows.find((item) => item.id === valueId)
      if (previous && previous.label !== value.label) {
        await client.query(
          `UPDATE product_variants SET option_values=jsonb_set(option_values,ARRAY[$1],to_jsonb($2::text)),updated_at=NOW()
           WHERE option_values->>$1=$3`,
          [input.name, value.label, previous.label]
        )
      }
      await client.query(
        `INSERT INTO product_option_values(id,option_id,label,color_code,position) VALUES($1,$2,$3,$4,$5)
         ON CONFLICT(id) DO UPDATE SET label=$3,color_code=$4,position=$5,updated_at=NOW()`,
        [valueId, id, value.label, input.type === "color" ? value.colorCode || null : null, position]
      )
    }

    const retainedIds = input.values.map((value) => value.id).filter(Boolean)
    const removed = existingValues?.rows.filter((value) => !retainedIds.includes(value.id)) ?? []
    for (const value of removed) {
      await client.query(`DELETE FROM product_variants WHERE option_values->>$1=$2`, [input.name, value.label])
    }
    if (retainedIds.length > 0) {
      await client.query(`DELETE FROM product_option_values WHERE option_id=$1 AND NOT(id=ANY($2::uuid[]))`, [id, retainedIds])
    } else {
      await client.query(`DELETE FROM product_option_values WHERE option_id=$1`, [id])
    }

    await client.query("COMMIT")
    return id
  } catch (error) {
    await client.query("ROLLBACK")
    throw error
  } finally {
    client.release()
  }
}

export async function deleteProductOption(id: string) {
  await query(`DELETE FROM product_options WHERE id=$1`, [id])
}
