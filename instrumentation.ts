export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || !process.env.DATABASE_URL) return
  const { retryOrderConfirmations } = await import("@/lib/services/orders.service")
  const timer = setInterval(() => {
    void retryOrderConfirmations().catch(error => console.error("Confirmation retry failed", error))
  }, 60_000)
  timer.unref()
}
