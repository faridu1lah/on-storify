import { revalidatePath } from "next/cache"

type StorefrontRevalidationOptions = {
  paths?: Array<string | null | undefined>
}

export function revalidateStorefront({ paths = [] }: StorefrontRevalidationOptions = {}) {
  const storefrontPaths = new Set([
    "/",
    "/shop",
    "/sitemap.xml",
    ...paths.filter((path): path is string => Boolean(path)),
  ])

  for (const path of storefrontPaths) {
    revalidatePath(path)
  }

  revalidatePath("/sitemap/[name]", "page")
}
