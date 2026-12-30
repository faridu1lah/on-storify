export const EMPLOYEE_SCOPES = [
  "overview.read",
  "products.read", "products.write",
  "collections.read", "collections.write",
  "orders.read", "orders.write",
  "reviews.read", "reviews.write",
  "customers.read", "customers.write",
  "pages.read", "pages.write",
  "discounts.read", "discounts.write",
  "shipping.read", "shipping.write",
  "menus.read", "menus.write",
  "media.read", "media.write",
  "addons.read", "addons.write",
  "settings.read", "settings.write",
] as const

export type EmployeeScope = (typeof EMPLOYEE_SCOPES)[number]

export const EMPLOYEE_SCOPE_SET = new Set<string>(EMPLOYEE_SCOPES)

export const ADMIN_SECTIONS = [
  { key: "overview", label: "dashboard", read: "overview.read", write: undefined },
  { key: "collections", label: "collections", read: "collections.read", write: "collections.write" },
  { key: "products", label: "products", read: "products.read", write: "products.write" },
  { key: "product-options", label: "productOptions", read: "products.read", write: "products.write" },
  { key: "orders", label: "orders", read: "orders.read", write: "orders.write" },
  { key: "reviews", label: "reviews", read: "reviews.read", write: "reviews.write" },
  { key: "customers", label: "customers", read: "customers.read", write: "customers.write" },
  { key: "pages", label: "pages", read: "pages.read", write: "pages.write" },
  { key: "discounts", label: "discounts", read: "discounts.read", write: "discounts.write" },
  { key: "shipping", label: "shipping", read: "shipping.read", write: "shipping.write" },
  { key: "menus", label: "menus", read: "menus.read", write: "menus.write" },
  { key: "media", label: "media", read: "media.read", write: "media.write" },
  { key: "add-ons", label: "addOns", read: "addons.read", write: "addons.write" },
  { key: "settings", label: "settings", read: "settings.read", write: "settings.write" },
] as const satisfies ReadonlyArray<{ key: string; label: string; read: EmployeeScope; write?: EmployeeScope }>

export function hasScope(user: { role: string; scopes: readonly string[] }, scope: EmployeeScope) {
  return user.role === "admin" || (user.role === "employee" && user.scopes.includes(scope))
}

export function firstAllowedAdminPath(user: { role: string; scopes: readonly string[] }) {
  if (user.role === "admin") return "/admin/overview"
  const section = ADMIN_SECTIONS.find((item) => hasScope(user, item.read))
  return section ? `/admin/${section.key}` : null
}
