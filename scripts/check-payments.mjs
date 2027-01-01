import { pathToFileURL } from "node:url"
import { connect } from "./platform-local.mjs"
import { local } from "./install/provider.mjs"
import { destination } from "./rollout.mjs"

export async function comparePayments(db, tenant) {
  const res = await fetch("http://127.0.0.1:18026/ledger/" + tenant, {
    redirect: "error",
    signal: AbortSignal.timeout(3000),
  })
  if (!res.ok) throw Error("Simulator niet bereikbaar")
  const payments = await res.json()
  const { rows } = await db.query(
    "SELECT id,order_number,payment_provider_id,payment_currency,total,payment_status FROM orders WHERE payment_method='mollie' AND payment_mode='test' AND left(payment_provider_id,6)='local_'",
  )
  const issues = []
  for (const order of rows) {
    const p = payments.find((p) => p.id === order.payment_provider_id)
    if (!p) issues.push([order.order_number, "Ontbreekt bij simulator"])
    else if (
      p.metadata.orderId !== order.id ||
      p.metadata.orderNumber !== order.order_number ||
      p.amount.currency !== order.payment_currency ||
      p.amount.value !== Number(order.total).toFixed(2) ||
      (p.status === "open" ? "pending" : p.status) !== order.payment_status
    )
      issues.push([order.order_number, "Referentie, valuta, bedrag of status wijkt af"])
  }
  for (const p of payments) {
    if (rows.some((r) => r.payment_provider_id === p.id)) continue
    if (rows.some((r) => r.id === p.metadata.orderId) && ["failed", "expired", "canceled"].includes(p.status))
      continue
    issues.push([p.metadata.orderNumber, "Geen actuele order voor deze betaling"])
  }
  return issues
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const c = local()
  const platform = await connect(c.platform)
  try {
    const {
      rows: [shop],
    } = await platform.query("SELECT id FROM tenants WHERE slug=$1", [process.argv[2]])
    if (!shop) throw Error("Geef een lokale winkelslug op")
    const target = await destination(platform, c, shop.id)
    const db = await connect(target.app)
    try {
      const issues = await comparePayments(db, shop.id)
      if (issues.length) {
        console.table(issues)
        process.exitCode = 1
      } else console.log("Geen verschillen voor lokale testbetalingen")
    } finally {
      await db.end()
    }
  } finally {
    await platform.end()
  }
}
