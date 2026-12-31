export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || !process.env.PLATFORM_DATABASE_READ_URL) return
  const { retryOrderConfirmations } = await import("@/lib/services/orders.service")
  const { retryOutbox } = await import("@/lib/services/email-outbox.service")
  const { forEachActiveShop } = await import("@/lib/db")
  let running = false
  const timer = setInterval(async () => {
    if (running) return
    running = true
    try {
      await forEachActiveShop(async () => {
        await retryOrderConfirmations()
        await retryOutbox()
      })
    } catch {
      console.error("Confirmation retry unavailable")
    } finally {
      running = false
    }
  }, 60_000)
  timer.unref()
}
