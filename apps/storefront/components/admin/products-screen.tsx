"use client"

import { useState } from "react"
import { AdminProductsTab } from "@/components/admin/tabs/products-tab"
import type { Collection, Product } from "@/lib/types"

export function AdminProductsScreen({ initialProducts, collections }: { initialProducts: Product[]; collections: Pick<Collection, "slug" | "title">[] }) {
  const [products, setProducts] = useState(initialProducts)

  async function removeProduct(productId: string) {
    const response = await fetch("/api/admin/products", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ productId }),
    }).catch(() => null)

    if (!response?.ok) return
    setProducts((prev) => prev.filter((product) => product.id !== productId))
  }

  return <AdminProductsTab products={products} collections={collections} onDelete={(productId) => void removeProduct(productId)} />
}
