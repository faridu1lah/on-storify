"use client"

import { useRouter } from "next/navigation"
import { AdminOrdersTab } from "@/components/admin/tabs/orders-tab"

type AdminOrderItem = {
  productId: string | null
  name: string
  image: string
  variantLabel: string
  quantity: number
  price: number
}

type AdminOrder = {
  id: string
  orderNumber: string
  createdAt: string
  status: "processing" | "shipped" | "delivered" | "cancelled"
  paymentMethod: "cod" | "mollie"
  paymentStatus: "pending" | "paid" | "failed" | "canceled" | "expired"
  subtotal: number
  shippingCost: number
  discountCode: string | null
  discountAmount: number
  total: number
  shippingAddress: string
  trackingNumber: string | null
  userEmail: string
  userName: string
  items: AdminOrderItem[]
}

export function AdminOrdersScreen({ initialOrders, initialSelectedOrderId = null }: { initialOrders: AdminOrder[]; initialSelectedOrderId?: string | null }) {
  const router = useRouter()
  void initialSelectedOrderId
  return <AdminOrdersTab orders={initialOrders} selectedOrder={null} onSelectOrder={(orderId) => router.push(orderId ? `/admin/orders/${orderId}` : "/admin/orders")} />
}
