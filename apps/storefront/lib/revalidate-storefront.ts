import { revalidateTag } from "next/cache"
import { tenantId } from "@/lib/db"
import { tenantKey } from "@/lib/cache-config"

// Paths are shared across domains. Never invalidate another tenant's path.
export async function revalidateStorefront({paths = []}: {paths?: Array<string | null | undefined>} = {}) {
  const id = await tenantId()
  revalidateTag(tenantKey(id,"storefront"), { expire: 0 })
  for (const path of new Set(paths)) {
    if (path && path.length < 190) revalidateTag(tenantKey(id,path), { expire: 0 })
  }
}
