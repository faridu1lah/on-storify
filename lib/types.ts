export type PaymentMethod = "cod" | "mollie"
export type PaymentStatus = "pending" | "paid" | "failed" | "canceled" | "expired"

export interface Product {
  id: string
  updatedAt?: string
  slug: string
  name: string
  sku?: string
  price: number
  stock: number
  originalPrice?: number
  collectionSlug: string
  images: string[]
  imageAlts: string[]
  tags: string[]
  variants: ProductVariant[]
  options?: ProductOption[]
  description: string
  seoTitle?: string
  seoDescription?: string
  details: { label: string; content: string }[]
  isFeatured: boolean
  isNew: boolean
  isBestseller: boolean
  ratingAverage?: number
  reviewCount?: number
}

export interface Collection {
  id?: string
  slug: string
  title: string
  subtitle: string
  description: string
  image: string
  isActive?: boolean
  count: number
}
export interface ProductVariant { id: string; optionValues: Record<string, string>; sku: string; price: number; stock: number }
export type ProductOptionType = "text" | "color"
export interface ProductOptionValue { id: string; label: string; colorCode?: string }
export interface ProductOption { id: string; name: string; type: ProductOptionType; values: ProductOptionValue[] }

export interface OrderItem {
  id: string
  productId: string | null
  productSlug?: string
  name: string
  image: string
  variantId?: string
  variantLabel: string
  quantity: number
  price: number
}

export type ReviewStatus = "pending" | "approved" | "rejected"
export interface ProductReview {
  id: string
  productId: string
  productName?: string
  userName: string
  rating: number
  title: string
  content: string
  status: ReviewStatus
  verifiedPurchase: true
  createdAt: string
  updatedAt: string
}
export interface ProductReviewSummary {
  average: number
  count: number
  distribution: Record<1 | 2 | 3 | 4 | 5, number>
}

export interface Order {
  id: string
  date: string
  status: "processing" | "shipped" | "delivered" | "cancelled"
  paymentMethod: PaymentMethod
  paymentStatus: PaymentStatus
  items: OrderItem[]
  subtotal: number
  shippingCost: number
  discountCode?: string
  discountAmount: number
  total: number
  shippingAddress: string
  trackingNumber?: string
}

export interface Address {
  id: string
  label: string
  name: string
  street: string
  city: string
  state: string
  zip: string
  country: string
  phone: string
  isDefault: boolean
}

export interface UserProfile {
  name: string
  email: string
  phone: string
  newsletterSubscribed: boolean
  addresses: Address[]
  wishlistIds: string[]
}

export interface CartItem {
  product: Product
  quantity: number
  variantId?: string
  variantLabel: string
}
