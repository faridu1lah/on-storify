export function shopStorageKey(key: string) {
  const tenant = document.documentElement.dataset.shop
  if (!tenant) throw Error("Missing shop context")
  return `tenant:${tenant}:${key}`
}
