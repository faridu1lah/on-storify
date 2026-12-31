import { readFileSync } from "node:fs"
import { PGlite } from "@electric-sql/pglite"
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest"
import { restartMolliePaymentForUserOrder, syncMolliePaymentForOrder, markOrderPaymentRetryRequired } from "@/lib/services/orders.service"
import { searchProducts, getSuggestedProducts } from "@/lib/services/products.service"
import { POST } from "@/app/api/mollie/webhook/route"

const db = new PGlite()
const user = "00000000-0000-0000-0000-000000000001"
const create = vi.fn()
const lookup = vi.fn()
vi.mock("server-only", () => ({}))
vi.mock("@/lib/services/email-templates.service", () => ({ buildOrderConfirmationEmail: () => ({ subject: "Confirmation", text: "Test" }), buildOrderStatusEmail: () => ({ subject: "Test", text: "Test" }) }))
vi.mock("@/lib/services/email-outbox.service", () => ({ addOutboxEmail: vi.fn() }))
vi.mock("@/lib/db", () => {
  const query = async (sql: string, params: unknown[]) => {
    const result = await db.query(sql, params)
    return { ...result, rowCount: result.affectedRows }
  }
  const addresses = {
    async findMany({ where }: { where: { user_id: string } }) {
      return (await query("SELECT * FROM addresses WHERE user_id=$1 ORDER BY is_default DESC, created_at DESC", [where.user_id])).rows
    },
  }
  const withShop = (work: (client: { addresses: typeof addresses }) => unknown) => work({ addresses })
  return { tenantId: async () => "unit-shop", query, withShop, getPool: () => ({ connect: () => ({ query, release() {} }) }) }
})
vi.mock("@/lib/services/company.service", () => ({ getCompanySettings: () => ({ currency: "EUR", paymentMethods: ["cod", "mollie"] }) }))
vi.mock("@/lib/auth", () => ({ getSessionUser: () => ({ id: user }) }))
vi.mock("next/server", async importOriginal => ({ ...await importOriginal<typeof import("next/server")>(), after: vi.fn() }))
vi.mock("@/lib/services/payments/mollie.service", () => ({
  isMollieConfigured: async () => true,
  createMollieHostedPayment: () => create(),
  getMolliePayment: async () => ({
    id: "old", mode: "test", amount: { currency: "EUR", value: "20.00" },
    metadata: { orderId: (await db.query<{id:string}>("SELECT id FROM orders WHERE order_number='A'")).rows[0].id,
      orderNumber: "A", paymentMethod: "mollie", tenantId: "unit-shop" },
    ...await lookup(),
  }),
  mapMollieStatus: (status: string) => status,
}))

beforeAll(async () => {
  await db.exec(readFileSync("db/schema.sql", "utf8").replace("CREATE EXTENSION IF NOT EXISTS pgcrypto;", ""))
  await db.exec(`
    INSERT INTO users(id,email,password_hash,name) VALUES ('${user}','test@example.org','x','Test');
    INSERT INTO products(slug,name,price,collection_slug,images,stock,description,details)
    VALUES ('tee','Tee',10,'summer-wear','{}',3,'cotton','[{"label":"Fit","content":"Relaxed"}]'),
           ('tee2','Tee Two',10,'summer-wear','{}',3,'cotton','[]');
    INSERT INTO product_variants(product_id,option_values,price,stock)
      SELECT id,'{"Color":"Blue"}',10,3 FROM products WHERE slug='tee';
    INSERT INTO orders(order_number,user_id,status,total,payment_method,shipping_address)
      VALUES ('A','${user}','processing',20,'mollie','test');
    INSERT INTO order_items(order_id,product_id,variant_id,name,image,quantity,price)
      SELECT o.id,v.product_id,v.id,'Tee','',2,10 FROM orders o CROSS JOIN product_variants v;
  `)
}, 30000)
afterAll(() => db.close())
beforeEach(async () => {
  create.mockReset().mockResolvedValue({ paymentId: "new", checkoutUrl: "checkout" })
  lookup.mockReset().mockResolvedValue({ status: "failed" })
  await db.exec(`
    UPDATE products SET stock=3;
    UPDATE product_variants SET stock=3;
    UPDATE orders SET status='processing',payment_status='pending',payment_provider='mollie',
      payment_provider_id='old',payment_mode='test',payment_currency='EUR',payment_retry_sent_at=now(),order_confirmation_sent_at=now();
  `)
})
async function stock() {
  return (await db.query("SELECT p.stock, v.stock AS variant FROM products p JOIN product_variants v ON p.id=v.product_id")).rows[0]
}
const retry = () => restartMolliePaymentForUserOrder("A", user)

it("releases once and reserves both stocks on retry", async () => {
  await syncMolliePaymentForOrder("A")
  await syncMolliePaymentForOrder("A")
  expect(await stock()).toEqual({ stock: 5, variant: 5 })
  await retry()
  expect(await stock()).toEqual({ stock: 3, variant: 3 })
})
it("rolls back variant stock when product sells out", async () => {
  await syncMolliePaymentForOrder("A")
  await db.exec("UPDATE products SET stock=0")
  await expect(retry()).rejects.toThrow("no longer available")
  expect(await stock()).toEqual({ stock: 0, variant: 5 })
  expect(create).not.toHaveBeenCalled()
})
it("rolls back when payment creation fails", async () => {
  await syncMolliePaymentForOrder("A")
  create.mockRejectedValueOnce(new Error("offline"))
  await expect(retry()).rejects.toThrow("offline")
  expect(await stock()).toEqual({ stock: 5, variant: 5 })
})
it("restores inventory after checkout setup fails", async () => {
  const { rows } = await db.query<{ id: string }>("UPDATE orders SET payment_provider_id=NULL RETURNING id")
  await markOrderPaymentRetryRequired(rows[0].id)
  await markOrderPaymentRetryRequired(rows[0].id)
  expect(await stock()).toEqual({ stock: 5, variant: 5 })
})
it.each(["shipped", "delivered"])("preserves %s on paid callbacks", async (status) => {
  await db.query("UPDATE orders SET status=$1", [status])
  lookup.mockResolvedValue({ status: "paid" })
  await syncMolliePaymentForOrder("A")
  expect(await syncMolliePaymentForOrder("A")).toMatchObject({ status, paymentStatus: "paid" })
})
it("recognizes an already paid retry", async () => {
  lookup.mockResolvedValue({ status: "paid" })
  expect(await retry()).toMatchObject({ kind: "paid" })
  expect(create).not.toHaveBeenCalled()
})
it("signals transient webhook failure", async () => {
  lookup.mockRejectedValueOnce(new Error("offline"))
  const log = vi.spyOn(console, "error").mockImplementation(() => {})
  const response = await POST(new Request("https://example.org", { method: "POST", body: new URLSearchParams({ id: "old" }) }))
  log.mockRestore()
  expect(response.status).toBe(503)
})
it("limits results and matches details, collections and variants", async () => {
  expect((await searchProducts("blue relaxed summer wear")).map(p => p.slug)).toEqual(["tee"])
  expect((await searchProducts("tee", 1)).map(p => p.slug)).toEqual(["tee"])
  expect(await getSuggestedProducts(1)).toHaveLength(1)
})

it("prevents a second payment during initial checkout", async () => {
  await db.exec("UPDATE orders SET payment_provider_id=NULL")
  await expect(retry()).rejects.toThrow("still in progress")
  expect(create).not.toHaveBeenCalled()
})

it("ignores an outdated callback after a new payment is attached", async () => {
  lookup.mockImplementationOnce(async () => {
    await db.exec("UPDATE orders SET payment_provider_id='new'")
    return { status: "failed" }
  })
  expect(await syncMolliePaymentForOrder("A")).toMatchObject({ status: "processing", paymentStatus: "pending" })
  expect(await stock()).toEqual({ stock: 3, variant: 3 })
})

it("distinguishes an unavailable rate from explicitly free shipping", async () => {
  const { evaluateShippingCost } = await import("@/lib/services/shipping-rules.service")
  await db.exec(`INSERT INTO shipping_rules(name,country_code,min_total,cost)
    VALUES ('Free NL','NL',100,0), ('Belgium','BE',0,20)`)
  await expect(evaluateShippingCost("NL", "", 99)).rejects.toThrow("Shipping unavailable")
  expect(await evaluateShippingCost("NL", "", 100)).toMatchObject({ cost: 0 })
  expect(await evaluateShippingCost("BE", "", 349)).toMatchObject({ cost: 20 })
})

it("rejects changed shipping and reserves inventory only once per checkout", async () => {
  const { createOrderFromLineItems } = await import("@/lib/services/orders.service")
  await db.exec(`INSERT INTO shipping_rules(name,country_code,cost) VALUES ('France','FR',10);
    UPDATE products SET images=ARRAY['/images/test.webp'];`)
  const { rows } = await db.query<{ product_id: string; id: string }>("SELECT product_id,id FROM product_variants")
  const checkoutKey = crypto.randomUUID()
  const submit = (expectedShippingCost: number, key = checkoutKey) => createOrderFromLineItems(user,
    [{ productId: rows[0].product_id, variantId: rows[0].id, quantity: 1 }], "Paris", {
      shippingCountry: "FR", checkoutKey: key, expectedShippingCost,
    })
  await expect(submit(0)).rejects.toThrow("Shipping changed")
  expect(await submit(10)).toMatchObject({ total: 20 })
  await expect(submit(10, crypto.randomUUID())).rejects.toThrow("Duplicate checkout")
  await db.query("UPDATE orders SET created_at=NOW()-INTERVAL '1 hour' WHERE checkout_key=$1", [checkoutKey])
  await expect(submit(10)).rejects.toThrow("Duplicate checkout")
  expect(await stock()).toEqual({ stock: 2, variant: 2 })
  expect((await db.query("SELECT id FROM orders WHERE checkout_key=$1", [checkoutKey])).rows).toHaveLength(1)
})

it("offers free shipping only above the final destination tier", async () => {
  const { evaluateShippingCost } = await import("@/lib/services/shipping-rules.service")
  await db.exec(`INSERT INTO shipping_rules(name,country_code,min_total,max_total,cost,is_active) VALUES
    ('Standard','NL',0,100,10,true), ('Reduced','NL',110,200,5,true),
    ('Inactive','NL',201,NULL,15,false), ('Fallback',NULL,0,NULL,20,true)`)
  try {
    await db.exec("UPDATE shipping_rules SET is_active=false WHERE name='Free NL'")
    expect((await evaluateShippingCost("NL", "NH", 100)).cost).toBe(10)
    expect((await evaluateShippingCost("NL", "NH", 105)).cost).toBe(20)
    expect((await evaluateShippingCost("NL", "NH", 200)).cost).toBe(5)
    expect((await evaluateShippingCost("NL", "NH", 200.01)).cost).toBe(0)
    expect((await evaluateShippingCost("NL", "NH", 349)).cost).toBe(0)
    expect((await evaluateShippingCost("DE", "", 349)).cost).toBe(20)
  } finally {
    await db.exec("DELETE FROM shipping_rules WHERE name IN ('Standard','Reduced','Inactive','Fallback'); UPDATE shipping_rules SET is_active=true WHERE name='Free NL'")
  }
})

it("keeps variant references on edit and handles partial and damaged returns once", async () => {
  const { getProductById, updateProduct } = await import("@/lib/services/products.service")
  const { recordReturn, getAdminOrders, updateOrderStatus } = await import("@/lib/services/orders.service")
  await db.exec("UPDATE orders SET status='delivered' WHERE order_number='A'")
  const order = (await getAdminOrders()).find(entry => entry.orderNumber === "A")!
  const item = order.items[0]
  const product = await getProductById(item.productId!)
  await updateProduct({ ...product!, name: "Edited tee" })
  const input = { orderId: order.id, itemId: item.id, expectedReturned: 0, quantity: 1, restock: true }
  await recordReturn(input)
  await expect(recordReturn(input)).rejects.toThrow("already processed")
  await expect(recordReturn({ ...input, expectedReturned: 1, quantity: 2 })).rejects.toThrow("Invalid")
  await recordReturn({ ...input, expectedReturned: 1, restock: false })
  await expect(updateOrderStatus(order.id, "cancelled")).rejects.toThrow("Invalid order transition")
  expect((await getAdminOrders({ id: order.id }))[0].items[0]).toMatchObject({
    returnedQuantity: 2, restockedQuantity: 1, variantId: item.variantId,
  })
  expect(await stock()).toEqual({ stock: 4, variant: 4 })
})

it("shows low and sold-out variants independently from total stock", async () => {
  const { stockAlerts } = await import("@/lib/stock-alerts")
  const variants = [0, 5, 6].map((stock, i) => ({
    id: String(i), optionValues: { Size: ["S", "M", "L"][i], Color: "Blue" }, stock, price: 10, sku: "",
  }))
  expect(stockAlerts({ stock: 11, variants })).toEqual([
    { label: "Size: S · Color: Blue", stock: 0 },
    { label: "Size: M · Color: Blue", stock: 5 },
  ])
  expect(stockAlerts({ stock: 5, variants: [] })).toEqual([{ label: "", stock: 5 }])
  expect(stockAlerts({ stock: 6, variants: [] })).toEqual([])
})

it("restocks an admin cancellation once and prevents reopening without reservation", async () => {
  const { getAdminOrders, updateOrderStatus, recordReturn } = await import("@/lib/services/orders.service")
  const order = (await getAdminOrders()).find(entry => entry.orderNumber === "A")!
  await db.query("UPDATE order_items SET returned_quantity=0, restocked_quantity=0 WHERE order_id=$1", [order.id])
  await updateOrderStatus(order.id, "cancelled")
  await updateOrderStatus(order.id, "cancelled")
  await expect(updateOrderStatus(order.id, "processing")).rejects.toThrow("Invalid order transition")
  await expect(recordReturn({
    orderId: order.id, itemId: order.items[0].id, quantity: 1, expectedReturned: 0, restock: true,
  })).rejects.toThrow("Order not shipped")
  expect(await stock()).toEqual({ stock: 5, variant: 5 })
})

it("saves setup rates once per destination and rolls back incomplete settings", async () => {
  const { saveSetupShipping, evaluateShippingCost } = await import("@/lib/services/shipping-rules.service")
  const rate = { country: "IT", cost: 8.5, maxTotal: 100 }
  await expect(saveSetupShipping(["IT", "ES"], [rate])).rejects.toThrow("Missing shipping rate")
  await expect(evaluateShippingCost("IT", "", 10)).rejects.toThrow("Shipping unavailable")
  await saveSetupShipping(["IT"], [rate])
  expect((await evaluateShippingCost("IT", "", 100)).cost).toBe(8.5)
  expect((await evaluateShippingCost("IT", "", 101)).cost).toBe(0)
  await saveSetupShipping(["IT"], [{ ...rate, cost: 9, maxTotal: null }])
  expect((await evaluateShippingCost("IT", "", 101)).cost).toBe(9)
  expect((await db.query("SELECT id FROM shipping_rules WHERE country_code='IT'")).rows).toHaveLength(1)
})

it("reports the first reachable free rate for each destination, including inclusive limits", async () => {
  const { evaluateShippingCost } = await import("@/lib/services/shipping-rules.service")
  await db.exec(`INSERT INTO shipping_rules(name,country_code,min_total,max_total,cost) VALUES
    ('First','AT',0,50,12), ('Second','AT',50.01,100,6),
    ('Flat','CH',0,NULL,10), ('Paid','PT',0,79.99,5), ('Free','PT',80,NULL,0)`)
  expect((await evaluateShippingCost("AT", "", 25)).freeShippingAt).toBe(100.01)
  expect((await evaluateShippingCost("AT", "", 100)).freeShippingAt).toBe(100.01)
  expect((await evaluateShippingCost("AT", "", 100.01)).freeShippingAt).toBe(0)
  expect((await evaluateShippingCost("CH", "", 25)).freeShippingAt).toBeNull()
  expect((await evaluateShippingCost("PT", "", 25)).freeShippingAt).toBe(80)
})

it("retries rejected mail and marks the confirmation only after delivery", async () => {
  const { deliverOrderConfirmation, retryOrderConfirmations } = await import("@/lib/services/orders.service")
  const { addOutboxEmail } = await import("@/lib/services/email-outbox.service")
  const mail = vi.mocked(addOutboxEmail).mockReset().mockResolvedValueOnce(false).mockResolvedValueOnce(true)
  const log = vi.spyOn(console, "error").mockImplementation(() => {})
  const { rows } = await db.query<{ id: string }>(`UPDATE orders SET payment_status='paid',
    order_confirmation_sent_at=NULL, confirmation_due_at=NOW() WHERE order_number='A' RETURNING id`)
  await deliverOrderConfirmation(rows[0].id)
  log.mockRestore()
  await retryOrderConfirmations()
  expect(mail).toHaveBeenCalledTimes(1)
  await db.exec("UPDATE orders SET confirmation_due_at=NOW() WHERE order_number='A'")
  await retryOrderConfirmations()
  await retryOrderConfirmations()
  expect(mail).toHaveBeenCalledTimes(2)
  expect((await db.query("SELECT order_confirmation_sent_at FROM orders WHERE order_number='A'")).rows[0]).toMatchObject({ order_confirmation_sent_at: expect.anything() })
})

it("uses the saved address and removes only purchased items once, even after a later payment", async () => {
  const { POST: checkout } = await import("@/app/api/account/checkout/route")
  const addressId = crypto.randomUUID()
  await db.query(`INSERT INTO addresses(id,user_id,label,name,street,city,state,zip,country,phone)
    VALUES ($1,$2,'Home','Test','Test street','Amsterdam','NH','1000','NL','000')`, [addressId, user])
  await db.exec(`INSERT INTO shipping_rules(name,country_code,min_total,max_total,cost) VALUES ('Local','NL',0,90,8);
    UPDATE products SET images=ARRAY['/images/test.webp'];
    INSERT INTO carts(user_id) VALUES ('${user}');
    INSERT INTO cart_items(cart_id,product_id,quantity) SELECT c.id,p.id,1 FROM carts c, products p WHERE slug='tee2'`)
  const productId = (await db.query<{ id: string }>("SELECT id FROM products WHERE slug='tee2'")).rows[0].id
  const response = await checkout(new Request("https://example.org", { method: "POST", body: JSON.stringify({
    addressId, shippingAddress: "Wrong address, Belgium", expectedShippingCost: 8, checkoutKey: crypto.randomUUID(),
    items: [{ productId, quantity: 1 }],
  }) }))
  const data = await response.json()
  expect(data.orderNumber).toMatch(/^ORD-\d{4}-[A-F0-9]{32}$/)
  expect((await db.query("SELECT shipping_address FROM orders WHERE order_number=$1", [data.orderNumber])).rows[0])
    .toMatchObject({ shipping_address: "Test street, Amsterdam, NH 1000, NL" })
  expect((await db.query("SELECT id FROM cart_items")).rows).toHaveLength(0)
  await db.exec("INSERT INTO cart_items(cart_id,product_id,quantity) SELECT c.id,p.id,1 FROM carts c, products p WHERE slug='tee2'")
  lookup.mockResolvedValue({ status: "paid" })
  await syncMolliePaymentForOrder("A")
  expect((await db.query("SELECT id FROM cart_items")).rows).toHaveLength(1)
})

it("computes shipping progress after a discount drops the cart below free shipping", async () => {
  const { POST: quote } = await import("@/app/api/account/shipping-quote/route")
  await db.exec(`INSERT INTO discounts(code,type,value) VALUES ('SAVE','fixed',20);
    INSERT INTO shipping_rules(name,country_code,state_code,max_total,cost) VALUES ('Regional','BE','BR',100,7)`)
  const response = await quote(new Request("https://example.org", { method: "POST", body: JSON.stringify({
    country: "BE", state: "BR", subtotal: 110, discount: { code: "SAVE", lines: [{ collection: "summer", total: 110 }] },
  }) }))
  expect((await response.json()).shipping).toMatchObject({ subtotal: 90, cost: 7, freeShippingAt: 100.01 })
})

it("retains extra quantities and other variants in the guest cart", async () => {
  const { remainingCart } = await import("@/lib/checkout-cart")
  const [product] = await getSuggestedProducts(1)
  const purchased = { product, quantity: 1, variantId: "blue", variantLabel: "Blue" }
  const other = { ...purchased, variantId: "red", variantLabel: "Red" }
  expect(remainingCart([{ ...purchased, quantity: 3 }, other], [purchased]))
    .toEqual([{ ...purchased, quantity: 2 }, other])
  expect(remainingCart([purchased, other], [purchased])).toEqual([other])
})

it("reuses the existing hosted checkout link for a pending Mollie payment", async () => {
  lookup.mockResolvedValue({ status: "pending", checkoutUrl: "https://example.org/checkout" })
  expect(await retry()).toEqual({ kind: "redirect", checkoutUrl: "https://example.org/checkout" })
  expect(create).not.toHaveBeenCalled()
})

it.each([
  { id: "wrong" }, { mode: "live" }, { amount: { currency: "EUR", value: "19.99" } },
  { amount: { currency: "USD", value: "20.00" } }, { metadata: {} }, { status: "unknown" },
])("rejects mismatched payments %j", async mismatch => {
  lookup.mockResolvedValue({status:"paid", ...mismatch})
  await expect(syncMolliePaymentForOrder("A")).rejects.toThrow("mismatch")
  expect((await db.query<{payment_status:string}>("SELECT payment_status FROM orders WHERE order_number='A'")).rows[0].payment_status).toBe("pending")
})

it("ignores delayed success after stock release", async () => {
  await syncMolliePaymentForOrder("A")
  lookup.mockResolvedValue({status:"paid"})
  expect(await syncMolliePaymentForOrder("A")).toMatchObject({paymentStatus:"failed"})
  expect(await stock()).toEqual({stock:5,variant:5})
})
