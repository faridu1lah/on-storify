import "server-only"

import type { PoolClient } from "pg"
import { query } from "@/lib/db"
import { getPool, tenantId } from "@/lib/db"
import type { Order, Product } from "@/lib/types"
import { randomUUID } from "node:crypto"
import { getUserCart } from "@/lib/services/carts.service"
import { getCompanySettings } from "@/lib/services/company.service"
import { evaluateDiscountCode } from "@/lib/services/discounts.service"
import { addOutboxEmail } from "@/lib/services/email-outbox.service"
import { buildGuestActivationEmail, buildOrderConfirmationEmail, buildOrderStatusEmail, buildPaymentRetryEmail } from "@/lib/services/email-templates.service"
import { createMollieHostedPayment, getMolliePayment, isMollieConfigured, mapMollieStatus } from "@/lib/services/payments/mollie.service"
import { rowsToProducts, type ProductRow } from "@/lib/services/products.service"
import { evaluateShippingCost } from "@/lib/services/shipping-rules.service"
import { roundCurrency } from "@/lib/services/shared/currency"
import { clearResetToken, getUserById, setResetToken } from "@/lib/services/users.service"
import { futureDate, generateToken } from "@/lib/tokens"
import { hashSecret } from "@/lib/secrets"
import { getPublicAppUrl } from "@/lib/public-url"
import { getProductPrice, getProductStock } from "@/lib/product-price"

interface OrderRow {
  id: string
  user_id: string
  order_number: string
  created_at: string
  status: Order["status"]
  shipping_cost: number
  discount_code: string | null
  discount_amount: number
  total: number
  payment_method: Order["paymentMethod"]
  payment_status: Order["paymentStatus"]
  payment_provider: string | null
  payment_provider_id: string | null
  payment_currency: "EUR" | "USD" | null
  payment_mode: string | null
  paid_at: string | null
  order_confirmation_sent_at: string | null
  payment_retry_token: string | null
  payment_retry_expires: string | null
  payment_retry_sent_at: string | null
  shipping_address: string
  tracking_number: string | null
}

interface OrderItemRow {
  id: string
  order_id: string
  product_id: string | null
  product_slug: string | null
  name: string
  image: string
  variant_id: string | null
  variant_label: string
  returned_quantity?: number
  restocked_quantity?: number
  quantity: number
  price: number
}

interface CheckoutLineInput {
  productId: string
  variantId?: string
  quantity: number
}

type CreatedOrderItem = {
  name: string
  variantLabel: string
  quantity: number
  price: number
}

type CreatedOrder = {
  id: string
  userId: string
  orderNumber: string
  subtotal: number
  total: number
  discountCode: string | null
  discountAmount: number
  shippingCost: number
  shippingAddress: string
  paymentMethod: Order["paymentMethod"]
  paymentStatus: Order["paymentStatus"]
  items: CreatedOrderItem[]
}

type OrderWithCustomerRow = OrderRow & {
  user_email: string
  user_name: string
}

type NormalizedCheckoutItem = {
  product: Product
  variantId?: string
  variantLabel: string
  quantity: number
}

function mapOrderItems(rows: OrderItemRow[]) {
  return rows.map((item) => ({
    id: item.id,
    productId: item.product_id,
    productSlug: item.product_slug ?? undefined,
    name: item.name,
    image: item.image,
    variantId: item.variant_id ?? undefined,
    variantLabel: item.variant_label,
    returnedQuantity: item.returned_quantity ?? 0,
    restockedQuantity: item.restocked_quantity ?? 0,
    quantity: item.quantity,
    price: Number(item.price),
  }))
}

async function reserveInventory(client: PoolClient, items: NormalizedCheckoutItem[]) {
  for (const item of items) {
    if (item.variantId) {
      const variant = await client.query(`UPDATE product_variants SET stock=stock-$2,updated_at=NOW() WHERE id=$1 AND product_id=$3 AND stock >= $2 RETURNING id`,[item.variantId,item.quantity,item.product.id])
      if (!variant.rows[0]) throw new Error(`Only ${getProductStock(item.product,item.variantId)} of ${item.product.name} available`)
    }
    const result = await client.query<{ id: string }>(
      `UPDATE products
       SET stock = stock - $2,
           updated_at = NOW()
       WHERE id = $1
         AND stock >= $2
       RETURNING id`,
      [item.product.id, item.quantity]
    )

    if (!result.rows[0]) {
      throw new Error(`Only ${getProductStock(item.product, item.variantId)} of ${item.product.name} available`)
    }
  }
}

type StockItem = Pick<OrderItemRow, "product_id" | "variant_id" | "variant_label" | "quantity">

async function restockItem(client: PoolClient, item: StockItem, quantity: number) {
  // Deleted variants lose their foreign key. Never credit another size or the parent alone.
  if (!item.product_id || (!item.variant_id && item.variant_label)) return false
  if (item.variant_id) {
    const variant = await client.query(
      "UPDATE product_variants SET stock=stock+$3, updated_at=NOW() WHERE id=$1 AND product_id=$2",
      [item.variant_id, item.product_id, quantity]
    )
    if (!variant.rowCount) return false
  }
  const product = await client.query(
    `UPDATE products SET stock=stock+$2, updated_at=NOW() WHERE id=$1
     AND ($3::uuid IS NOT NULL OR NOT EXISTS (SELECT 1 FROM product_variants WHERE product_id=$1))`,
    [item.product_id, quantity, item.variant_id]
  )
  return !!product.rowCount
}

async function restoreOrderInventory(client: PoolClient, orderId: string) {
  const { rows } = await client.query<StockItem>(
    "SELECT product_id, quantity, variant_id, variant_label FROM order_items WHERE order_id=$1 ORDER BY product_id, variant_id",
    [orderId]
  )
  for (const item of rows) await restockItem(client, item, item.quantity)
}

export async function recordReturn(input: {
  orderId: string
  itemId: string
  expectedReturned: number
  quantity: number
  restock: boolean
}) {
  return withLockedOrder(input.orderId, async (client, order) => {
    if (order.status !== "shipped" && order.status !== "delivered") throw new Error("Order not shipped")
    const { rows } = await client.query<StockItem>(
      `UPDATE order_items SET returned_quantity=returned_quantity+$4,
         restocked_quantity=restocked_quantity+CASE WHEN $5 THEN $4 ELSE 0 END
       WHERE order_id=$1 AND id=$2 AND returned_quantity=$3 AND $4::int > 0
         AND returned_quantity+$4 <= quantity
       RETURNING product_id, variant_id, variant_label, quantity`,
      [input.orderId, input.itemId, input.expectedReturned, input.quantity, input.restock]
    )
    if (!rows[0]) throw new Error("Invalid or already processed return")
    if (input.restock && !(await restockItem(client, rows[0], input.quantity))) {
      throw new Error("Product or variant unavailable")
    }
  })
}

export async function getUserOrders(userId: string): Promise<Order[]> {
  const ordersResult = await query<OrderRow>(
    `SELECT id, user_id, order_number, created_at, status, shipping_cost, discount_code, discount_amount, total, payment_method, payment_status, payment_provider, payment_provider_id, payment_currency, payment_mode, paid_at, order_confirmation_sent_at, payment_retry_token, payment_retry_expires, payment_retry_sent_at, shipping_address, tracking_number
     FROM orders
     WHERE user_id = $1
     ORDER BY created_at DESC`,
    [userId]
  )

  if (ordersResult.rows.length === 0) return []

  const orderIds = ordersResult.rows.map((o) => o.id)
  const itemResult = await query<OrderItemRow>(
    `SELECT oi.id, oi.order_id, oi.product_id, p.slug AS product_slug, oi.name, oi.image, oi.variant_id, oi.variant_label, oi.quantity, oi.price
     FROM order_items oi
     LEFT JOIN products p ON p.id=oi.product_id
     WHERE oi.order_id = ANY($1::uuid[])
     ORDER BY oi.created_at ASC`,
    [orderIds]
  )

  return ordersResult.rows.map((order) => {
    const items = mapOrderItems(itemResult.rows.filter((item) => item.order_id === order.id))
    const subtotal = roundCurrency(items.reduce((sum, item) => sum + item.price * item.quantity, 0))

    return {
      id: order.order_number,
      date: new Date(order.created_at).toISOString().slice(0, 10),
      status: order.status,
      paymentMethod: order.payment_method,
      paymentStatus: order.payment_status,
      items,
      subtotal,
      shippingCost: Number(order.shipping_cost),
      discountCode: order.discount_code ?? undefined,
      discountAmount: Number(order.discount_amount),
      total: Number(order.total),
      shippingAddress: order.shipping_address,
      trackingNumber: order.tracking_number ?? undefined,
    }
  })
}

export async function createOrderFromCart(
  userId: string,
  shippingAddress: string,
  options: {
    expectedItems: CheckoutLineInput[]
    checkoutKey: string
    expectedShippingCost: number
    discountCode?: string
    shippingCountry?: string
    shippingState?: string
    paymentMethod?: "cod" | "mollie"
  }
) {
  const cart = await getUserCart(userId)
  if (cart.length === 0) {
    throw new Error("Cart is empty")
  }

  const lineItems: CheckoutLineInput[] = cart.map((item) => ({
    productId: item.product.id,
    variantId: item.variantId,
    quantity: item.quantity,
  }))

  const signature = (lines: CheckoutLineInput[]) => JSON.stringify(lines.map(line =>
    [line.productId, line.variantId || "", line.quantity].join(":")).sort())
  if (signature(lineItems) !== signature(options.expectedItems)) throw new Error("Cart changed")
  return createOrderFromLineItems(userId, lineItems, shippingAddress, { ...options, consumeCart: true })
}

export async function createOrderFromLineItems(
  userId: string,
  lineItems: CheckoutLineInput[],
  shippingAddress: string,
  options: {
    consumeCart?: boolean
    checkoutKey: string
    expectedShippingCost: number
    discountCode?: string
    shippingCountry?: string
    shippingState?: string
    paymentMethod?: "cod" | "mollie"
  }
): Promise<CreatedOrder> {
  if (lineItems.length === 0) {
    throw new Error("Cart is empty")
  }

  const sanitizedItems = lineItems
    .map((item) => ({
      productId: item.productId,
      variantId: item.variantId,
      quantity: Math.floor(item.quantity),
    }))
    .filter((item) => item.productId && item.quantity > 0)

  if (sanitizedItems.length === 0) {
    throw new Error("Cart is empty")
  }

  const uniqueProductIds = Array.from(new Set(sanitizedItems.map((item) => item.productId)))
  const productsResult = await query<ProductRow>(
    `SELECT * FROM products WHERE id::text = ANY($1::text[])`,
    [uniqueProductIds]
  )
  const hydratedProducts = await rowsToProducts(productsResult.rows)
  const productMap = new Map(hydratedProducts.map((product) => [product.id, product]))

  const normalizedItems: NormalizedCheckoutItem[] = sanitizedItems.map((item) => {
    const product = productMap.get(item.productId)
    if (!product) {
      throw new Error("One or more products are invalid")
    }
    const availableStock = getProductStock(product, item.variantId)
    if (availableStock <= 0) {
      throw new Error(`${product.name} is sold out`)
    }
    if (item.quantity > availableStock) {
      throw new Error(`Only ${availableStock} of ${product.name} available`)
    }
    return {
      product,
      variantId: item.variantId,
      variantLabel: item.variantId ? Object.entries(product.variants.find(v => v.id === item.variantId)?.optionValues ?? {}).map(([k,v]) => `${k}: ${v}`).join(", ") : "",
      quantity: item.quantity,
    }
  })

  const subtotal = roundCurrency(normalizedItems.reduce((sum, i) => sum + getProductPrice(i.product, i.variantId) * i.quantity, 0))
  let total = subtotal
  let appliedDiscountCode: string | null = null
  let discountAmount = 0

  if (options?.discountCode?.trim()) {
    const collectionSubtotals = normalizedItems.reduce<Record<string, number>>((totals, item) => {
      totals[item.product.collectionSlug] = (totals[item.product.collectionSlug] ?? 0) + getProductPrice(item.product, item.variantId) * item.quantity
      return totals
    }, {})
    const discountEvaluation = await evaluateDiscountCode(options.discountCode, subtotal, collectionSubtotals)
    if (!discountEvaluation.valid) {
      throw new Error(discountEvaluation.reason)
    }
    total = discountEvaluation.totalAfterDiscount
    appliedDiscountCode = discountEvaluation.code
    discountAmount = discountEvaluation.discountAmount
  }

  const shippingCountry = options?.shippingCountry ?? ""
  const shippingState = options?.shippingState ?? ""
  const shippingEvaluation = await evaluateShippingCost(shippingCountry, shippingState, total)
  const shippingCost = shippingEvaluation.cost
  if (shippingCost !== options.expectedShippingCost) throw new Error("Shipping changed")
  total = roundCurrency(total + shippingCost)

  const year = new Date().getFullYear()
  const random = randomUUID().replaceAll("-", "").toUpperCase()
  const orderNumber = `ORD-${year}-${random}`
  const paymentMethod = options?.paymentMethod ?? "cod"
  const client = await getPool().connect()
  let orderId = ""

  try {
    await client.query("BEGIN")
    // Serialize checkout for this customer, including separate browser tabs.
    await client.query("SELECT id FROM users WHERE id=$1 FOR UPDATE", [userId])
    const recent = await client.query(
      `SELECT o.id FROM orders o
       WHERE o.user_id=$1 AND o.created_at >= NOW() - INTERVAL '30 seconds'
         AND o.status='processing' AND o.shipping_address=$2 AND o.total=$3
         AND o.checkout_key IS NOT NULL
         AND (SELECT jsonb_agg(jsonb_build_array(product_id, variant_id, quantity)
                              ORDER BY product_id, variant_id, quantity)
              FROM order_items WHERE order_id=o.id) = $4::jsonb
       LIMIT 1`,
      [userId, shippingAddress, total, JSON.stringify(normalizedItems
        .map(item => [item.product.id, item.variantId ?? null, item.quantity] as const)
        .sort(([a, av, aq], [b, bv, bq]) => a.localeCompare(b) || (av ?? "~").localeCompare(bv ?? "~") || aq - bq))],
    )
    if (recent.rows.length) throw new Error("Duplicate checkout")

    const orderResult = await client.query<{ id: string; order_number: string }>(
      `INSERT INTO orders (order_number, user_id, status, total, shipping_cost, discount_code, discount_amount, payment_method, payment_status, shipping_address, checkout_key, confirmation_due_at)
       VALUES ($1, $2, 'processing', $3, $4, $5, $6, $7, 'pending', $8, $9, CASE WHEN $7='cod' THEN NOW() END)
       ON CONFLICT (checkout_key) WHERE checkout_key IS NOT NULL DO NOTHING
       RETURNING id, order_number`,
      [
        orderNumber,
        userId,
        total,
        shippingCost,
        appliedDiscountCode,
        discountAmount,
        paymentMethod,
        shippingAddress,
        options.checkoutKey,
      ]
    )

    if (!orderResult.rows.length) throw new Error("Duplicate checkout")
    orderId = orderResult.rows[0].id
    if (options.consumeCart) {
      for (const item of normalizedItems) {
        const removed = await client.query(
          `DELETE FROM cart_items ci USING carts c
           WHERE c.user_id=$1 AND c.id=ci.cart_id AND ci.product_id=$2
             AND ci.variant_id IS NOT DISTINCT FROM $3 AND ci.quantity=$4`,
          [userId, item.product.id, item.variantId ?? null, item.quantity]
        )
        if (removed.rowCount !== 1) throw new Error("Cart changed")
      }
    }
    await reserveInventory(client, normalizedItems)

    for (const item of normalizedItems) {
      await client.query(
        `INSERT INTO order_items (order_id, product_id, name, image, variant_id, variant_label, quantity, price)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [orderId, item.product.id, item.product.name, item.product.images[0] ?? "", item.variantId ?? null, item.variantLabel, item.quantity, getProductPrice(item.product, item.variantId)]
      )
    }

    await client.query("COMMIT")
  } catch (error) {
    await client.query("ROLLBACK")
    throw error
  } finally {
    client.release()
  }

  return {
    id: orderId,
    userId,
    orderNumber,
    subtotal,
    total,
    discountCode: appliedDiscountCode,
    discountAmount,
    shippingCost,
    shippingAddress,
    paymentMethod,
    paymentStatus: "pending",
    items: normalizedItems.map((item) => ({
      name: item.product.name,
      variantLabel: item.variantLabel,
      quantity: item.quantity,
      price: getProductPrice(item.product, item.variantId),
    })) satisfies CreatedOrderItem[],
  }
}

export async function getAdminOrders(options: { id?: string; limit?: number } = {}) {
  const result = await query<OrderWithCustomerRow>(
    `SELECT o.id, o.user_id, o.order_number, o.created_at, o.status, o.shipping_cost, o.discount_code, o.discount_amount, o.total, o.payment_method, o.payment_status, o.payment_provider, o.payment_provider_id, o.payment_currency, o.payment_mode, o.paid_at, o.order_confirmation_sent_at, o.payment_retry_token, o.payment_retry_expires, o.payment_retry_sent_at, o.shipping_address, o.tracking_number,
            u.email AS user_email, u.name AS user_name
     FROM orders o
     JOIN users u ON u.id = o.user_id
     WHERE ($1::text IS NULL OR o.id::text=$1)
     ORDER BY o.created_at DESC LIMIT $2`,
    [options.id ?? null, options.limit ?? null]
  )

  if (result.rows.length === 0) return []

  const orderIds = result.rows.map((o) => o.id)
  const items = await query<OrderItemRow>(
    `SELECT oi.id, oi.order_id, oi.product_id, p.slug AS product_slug, oi.name, oi.image, oi.variant_id, oi.variant_label, oi.quantity, oi.price, oi.returned_quantity, oi.restocked_quantity
     FROM order_items oi
     LEFT JOIN products p ON p.id=oi.product_id
     WHERE oi.order_id = ANY($1::uuid[])
     ORDER BY oi.created_at ASC`,
    [orderIds]
  )

  return result.rows.map((o) => ({
    subtotal: roundCurrency(
      items.rows
        .filter((item) => item.order_id === o.id)
        .reduce((sum, item) => sum + Number(item.price) * item.quantity, 0)
    ),
    id: o.id,
    orderNumber: o.order_number,
    createdAt: o.created_at,
    status: o.status,
    paymentMethod: o.payment_method,
    paymentStatus: o.payment_status,
    shippingCost: Number(o.shipping_cost),
    discountCode: o.discount_code,
    discountAmount: Number(o.discount_amount),
    total: Number(o.total),
    shippingAddress: o.shipping_address,
    trackingNumber: o.tracking_number,
    userEmail: o.user_email,
    userName: o.user_name,
    items: mapOrderItems(items.rows.filter((item) => item.order_id === o.id)),
  }))
}

export async function updateOrderStatus(orderId: string, status: Order["status"], trackingNumber?: string) {
  const client = await getPool().connect()

  let row: { order_number: string; tracking_number: string | null; user_email: string; user_name: string } | undefined

  try {
    await client.query("BEGIN")

    const currentResult = await client.query<{ status: Order["status"]; payment_status: Order["paymentStatus"] }>(
      `SELECT status, payment_status
       FROM orders
       WHERE id = $1
       FOR UPDATE`,
      [orderId]
    )

    const current = currentResult.rows[0]
    if (!current) {
      await client.query("ROLLBACK")
      return
    }

    if (current.status === status) {
      await client.query("COMMIT")
      return
    }
    if (current.status === "cancelled" || (current.status !== "processing" && status !== "delivered")) {
      throw new Error("Invalid order transition")
    }
    if (status === "cancelled") {
      await restoreOrderInventory(client, orderId)
    }

    const result = await client.query<{ order_number: string; tracking_number: string | null; user_email: string; user_name: string }>(
      `UPDATE orders o
       SET status = $2,
           tracking_number = CASE WHEN $2 = 'shipped' THEN $3 ELSE o.tracking_number END,
           updated_at = NOW()
       FROM users u
       WHERE o.id = $1
         AND u.id = o.user_id
       RETURNING o.order_number, o.tracking_number, u.email AS user_email, u.name AS user_name`,
      [orderId, status, trackingNumber || null]
    )

    row = result.rows[0]
    await client.query("COMMIT")
  } catch (error) {
    await client.query("ROLLBACK")
    throw error
  } finally {
    client.release()
  }

  if (!row) return

  const reviewOrigin = status === "delivered" ? await getPublicAppUrl() : ""
  const reviewProducts = status === "delivered"
    ? Array.from(new Map((await getOrderItems(orderId)).filter((item) => item.productSlug).map((item) => [item.productId, { name: item.name, url: `${reviewOrigin}/shop/${item.productSlug}?review=1` }])).values())
    : []

  const statusEmail = await buildOrderStatusEmail({
    name: row.user_name,
    orderNumber: row.order_number,
    status,
    trackingUrl: row.tracking_number,
    reviewProducts,
  })

  await addOutboxEmail({
    toEmail: row.user_email,
    subject: statusEmail.subject,
    body: statusEmail.text,
    html: statusEmail.html,
    attachments: statusEmail.attachments,
  })
}

export async function updateCodPaymentStatus(orderId: string, paymentStatus: "pending" | "paid") {
  const result = await query(
    `UPDATE orders
     SET payment_status = $2,
         paid_at = CASE WHEN $2 = 'paid' THEN COALESCE(paid_at, NOW()) ELSE NULL END,
         updated_at = NOW()
     WHERE id = $1
       AND payment_method = 'cod'`,
    [orderId, paymentStatus]
  )

  return (result.rowCount ?? 0) > 0
}

async function getOrderWithCustomerByNumber(orderNumber: string) {
  const result = await query<OrderWithCustomerRow>(
    `SELECT o.id, o.user_id, o.order_number, o.created_at, o.status, o.shipping_cost, o.discount_code, o.discount_amount, o.total, o.payment_method, o.payment_status, o.payment_provider, o.payment_provider_id, o.payment_currency, o.payment_mode, o.paid_at, o.order_confirmation_sent_at, o.payment_retry_token, o.payment_retry_expires, o.payment_retry_sent_at, o.shipping_address, o.tracking_number,
            u.email AS user_email, u.name AS user_name
     FROM orders o
     JOIN users u ON u.id = o.user_id
     WHERE o.order_number = $1
     LIMIT 1`,
    [orderNumber]
  )

  return result.rows[0] ?? null
}

async function getOrderWithCustomerForUser(orderNumber: string, userId: string) {
  const result = await query<OrderWithCustomerRow>(
    `SELECT o.id, o.user_id, o.order_number, o.created_at, o.status, o.shipping_cost, o.discount_code, o.discount_amount, o.total, o.payment_method, o.payment_status, o.payment_provider, o.payment_provider_id, o.payment_currency, o.payment_mode, o.paid_at, o.order_confirmation_sent_at, o.payment_retry_token, o.payment_retry_expires, o.payment_retry_sent_at, o.shipping_address, o.tracking_number,
            u.email AS user_email, u.name AS user_name
     FROM orders o
     JOIN users u ON u.id = o.user_id
     WHERE o.order_number = $1
       AND o.user_id = $2
     LIMIT 1`,
    [orderNumber, userId]
  )

  return result.rows[0] ?? null
}

async function getOrderItems(orderId: string): Promise<Order["items"]> {
  const items = await query<OrderItemRow>(
    `SELECT oi.id, oi.order_id, oi.product_id, p.slug AS product_slug, oi.name, oi.image, oi.variant_id, oi.variant_label, oi.quantity, oi.price
     FROM order_items oi
     LEFT JOIN products p ON p.id=oi.product_id
     WHERE oi.order_id = $1
     ORDER BY oi.created_at ASC`,
    [orderId]
  )

  return mapOrderItems(items.rows)
}

export async function deliverOrderConfirmation(orderId: string) {
  // A lease prevents concurrent workers from sending the same confirmation.
  const claim = await query<{ order_number: string; confirmation_attempts: number }>(
    `UPDATE orders SET confirmation_due_at=NOW()+INTERVAL '10 minutes',
       confirmation_attempts=confirmation_attempts+1
     WHERE id=$1 AND confirmation_due_at<=NOW() AND order_confirmation_sent_at IS NULL
       AND status <> 'cancelled' AND (payment_method='cod' OR payment_status='paid')
     RETURNING order_number, confirmation_attempts`, [orderId])
  const job = claim.rows[0]
  if (!job) return
  try {
    const order = await getOrderWithCustomerByNumber(job.order_number)
    if (!order) throw new Error("Order unavailable")
    const email = await buildOrderConfirmationEmail({
      name: order.user_name, orderNumber: order.order_number, total: Number(order.total),
      currency: order.payment_currency ?? (await getCompanySettings()).currency, shippingAddress: order.shipping_address,
      items: await getOrderItems(order.id), discountCode: order.discount_code ?? undefined,
      discountAmount: Number(order.discount_amount),
    })
    const sent = await addOutboxEmail({
      toEmail: order.user_email, subject: email.subject, body: email.text,
      html: email.html, attachments: email.attachments,
    }, false)
    if (!sent) throw new Error("Email delivery failed")
    await query("UPDATE orders SET order_confirmation_sent_at=NOW(), confirmation_due_at=NULL WHERE id=$1", [orderId])
  } catch {
    const delay = Math.min(360, 2 ** (job.confirmation_attempts - 1))
    await query(
      `UPDATE orders SET confirmation_due_at=CASE WHEN confirmation_attempts < 10
        THEN NOW()+$2::int * INTERVAL '1 minute' END
       WHERE id=$1 AND order_confirmation_sent_at IS NULL AND confirmation_attempts=$3`,
      [orderId, delay, job.confirmation_attempts])
    console.error("Order confirmation deferred")
  }
}

export async function retryOrderConfirmations() {
  const { rows } = await query<{ id: string }>(
    `SELECT id FROM orders WHERE confirmation_due_at<=NOW() AND order_confirmation_sent_at IS NULL
       AND status <> 'cancelled' AND (payment_method='cod' OR payment_status='paid') ORDER BY confirmation_due_at LIMIT 10`)
  for (const row of rows) await deliverOrderConfirmation(row.id)
}

async function sendPaidOrderActivation(order: OrderWithCustomerRow) {
  const user = await getUserById(order.user_id)
  if (user && !user.email_verified) {
    const token = generateToken()
    const expiresAt = futureDate(60 * 24)
    await setResetToken(user.id, token, expiresAt)
    const baseUrl = await getPublicAppUrl()
    const setupLink = `${baseUrl}/reset-password?token=${token}`
    const activationEmail = await buildGuestActivationEmail({
      name: user.name,
      orderNumber: order.order_number,
      setupUrl: setupLink,
    })

    await addOutboxEmail({
      toEmail: user.email,
      subject: activationEmail.subject,
      body: activationEmail.text,
      html: activationEmail.html,
      attachments: activationEmail.attachments,
    })
  } else if (user?.email_verified) {
    await clearResetToken(user.id)
  }
}

async function issuePaymentRetryToken(orderId: string) {
  const token = generateToken()
  const expiresAt = futureDate(60 * 24)
  await query(
    `UPDATE orders
     SET payment_retry_token = $2,
         payment_retry_expires = $3,
         updated_at = NOW()
     WHERE id = $1`,
    [orderId, await hashSecret(token), expiresAt.toISOString()]
  )
  return { token, expiresAt }
}

async function markPaymentRetrySent(orderId: string) {
  const result = await query<{ id: string }>(
    `UPDATE orders
     SET payment_retry_sent_at = NOW(),
         updated_at = NOW()
     WHERE id = $1
       AND payment_retry_sent_at IS NULL
     RETURNING id`,
    [orderId]
  )

  return Boolean(result.rows[0])
}

async function sendPaymentRetryEmail(order: OrderWithCustomerRow, reason: "failed" | "canceled" | "expired") {
  const { token } = await issuePaymentRetryToken(order.id)
  const baseUrl = await getPublicAppUrl()
  const retryUrl = `${baseUrl}/checkout/pay/${token}`
  const retryEmail = await buildPaymentRetryEmail({
    name: order.user_name,
    orderNumber: order.order_number,
    retryUrl,
    reason,
  })

  await addOutboxEmail({
    toEmail: order.user_email,
    subject: retryEmail.subject,
    body: retryEmail.text,
    html: retryEmail.html,
    attachments: retryEmail.attachments,
  })
}

async function withLockedOrder<T>(id: string, run: (client: PoolClient, order: OrderRow) => Promise<T>) {
  const client = await getPool().connect()
  try {
    await client.query("BEGIN")
    const { rows } = await client.query<OrderRow>("SELECT * FROM orders WHERE id = $1 FOR UPDATE", [id])
    if (!rows[0]) throw new Error("Order not found.")
    const result = await run(client, rows[0])
    await client.query("COMMIT")
    return result
  } catch (error) {
    await client.query("ROLLBACK")
    throw error
  } finally {
    client.release()
  }
}

export async function markOrderPaymentRetryRequired(orderId: string, reason: "failed" | "canceled" | "expired" = "failed") {
  const number = await withLockedOrder(orderId, async (client, current) => {
    if (current.payment_method !== "mollie" || current.payment_provider_id ||
        current.payment_status !== "pending" || current.status !== "processing") return null
    await restoreOrderInventory(client, orderId)
    await client.query(
      "UPDATE orders SET payment_status=$2, status='cancelled', updated_at=NOW() WHERE id=$1",
      [orderId, reason]
    )
    return current.order_number
  })
  if (!number) return null
  const order = await getOrderWithCustomerByNumber(number)
  if (!order) return null

  const retryEmailSent = await markPaymentRetrySent(order.id)
  if (retryEmailSent) {
    await sendPaymentRetryEmail(order, reason)
  }

  return {
    orderNumber: order.order_number,
    retryEmailSent,
  }
}

export async function attachMolliePaymentToOrder(orderId: string, payment: Awaited<ReturnType<typeof createMollieHostedPayment>>, client?: PoolClient) {
  const sql = `UPDATE orders
     SET payment_provider = 'mollie',
         payment_provider_id = $2, payment_currency = $3, payment_mode = $4,
         status = 'processing',
         payment_status = 'pending',
         payment_retry_sent_at = NULL,
         updated_at = NOW()
     WHERE id = $1`
  const params = [orderId, payment.paymentId, payment.currency, payment.mode]
  if (client) await client.query(sql, params)
  else await query(sql, params)
}

async function verifyPayment(order: OrderRow, payment: Awaited<ReturnType<typeof getMolliePayment>>) {
  const meta = payment.metadata as Record<string, unknown> | null
  const currency = order.payment_currency ?? (await getCompanySettings()).currency
  const scoped = Boolean(process.env.PLATFORM_DATABASE_READ_URL && order.payment_mode)
  if (order.payment_method !== "mollie" || order.payment_provider !== "mollie" ||
      payment.id !== order.payment_provider_id || (order.payment_mode && payment.mode !== order.payment_mode) ||
      payment.amount?.currency !== currency || payment.amount.value !== Number(order.total).toFixed(2) ||
      meta?.orderId !== order.id || meta.orderNumber !== order.order_number || meta.paymentMethod !== "mollie" ||
      ((scoped || meta.tenantId !== undefined) && meta.tenantId !== await tenantId()) ||
      !["open", "pending", "authorized", "paid", "failed", "expired", "canceled"].includes(payment.status)) {
    throw new Error("Mollie payment mismatch")
  }
}

export async function syncMolliePaymentForOrder(orderNumber: string, expectedId?: string) {
  const order = await getOrderWithCustomerByNumber(orderNumber)
  if (!order || (expectedId && expectedId !== order.payment_provider_id)) return null

  const items = await getOrderItems(order.id)

  if (order.payment_method !== "mollie" || !order.payment_provider_id) {
    return {
      orderNumber: order.order_number,
      status: order.status,
      paymentStatus: order.payment_status,
      paymentMethod: order.payment_method,
      total: Number(order.total),
      shippingAddress: order.shipping_address,
      userEmail: order.user_email,
      retryEmailSent: Boolean(order.payment_retry_sent_at),
      items,
    }
  }

  const payment = await getMolliePayment(order.payment_provider_id, order.payment_mode)
  const providerStatus = mapMollieStatus(payment.status)
  const { mappedStatus, nextOrderStatus, previous, shouldMarkCancelled } = await withLockedOrder(order.id, async (client, current) => {
    // A retry may have replaced this payment while Mollie was responding.
    const previous = current.payment_status
    const stale = current.payment_provider_id !== order.payment_provider_id || previous !== "pending" || current.status === "cancelled"
    if (!stale) await verifyPayment(current, payment)
    const mappedStatus = stale ? previous : providerStatus
    const shouldMarkCancelled = mappedStatus === "failed" || mappedStatus === "canceled" || mappedStatus === "expired"
    const nextOrderStatus = shouldMarkCancelled && current.status === "processing" ? "cancelled" : current.status
    if (!stale && (previous !== mappedStatus || nextOrderStatus !== current.status)) {
      if (nextOrderStatus !== current.status) await restoreOrderInventory(client, order.id)
      await client.query(
        `UPDATE orders SET payment_status=$2, status=$3,
         confirmation_due_at=CASE WHEN $2='paid' AND order_confirmation_sent_at IS NULL THEN NOW() ELSE confirmation_due_at END,
         paid_at=CASE WHEN $2='paid' THEN COALESCE(paid_at,NOW()) ELSE paid_at END,
         updated_at=NOW() WHERE id=$1`,
        [order.id, mappedStatus, nextOrderStatus]
      )
    }
    return { mappedStatus, nextOrderStatus, previous, shouldMarkCancelled }
  })

  if (mappedStatus === "paid" && previous !== "paid") {
    await deliverOrderConfirmation(order.id)
    if (!order.order_confirmation_sent_at) await sendPaidOrderActivation(order)
  }

  if (shouldMarkCancelled && previous !== mappedStatus && (await markPaymentRetrySent(order.id))) {
    await sendPaymentRetryEmail(order, mappedStatus as "failed" | "canceled" | "expired")
  }

  return {
    orderNumber: order.order_number,
    status: nextOrderStatus,
    paymentStatus: mappedStatus,
    paymentMethod: order.payment_method,
    total: Number(order.total),
    shippingAddress: order.shipping_address,
    userEmail: order.user_email,
    retryEmailSent: shouldMarkCancelled ? Boolean(order.payment_retry_sent_at) || previous !== mappedStatus : false,
    items,
  }
}

export async function restartMolliePaymentByToken(token: string) {
  const result = await query<OrderWithCustomerRow>(
    `SELECT o.id, o.user_id, o.order_number, o.created_at, o.status, o.shipping_cost, o.discount_code, o.discount_amount, o.total, o.payment_method, o.payment_status, o.payment_provider, o.payment_provider_id, o.payment_currency, o.payment_mode, o.paid_at, o.order_confirmation_sent_at, o.payment_retry_token, o.payment_retry_expires, o.payment_retry_sent_at, o.shipping_address, o.tracking_number,
            u.email AS user_email, u.name AS user_name
     FROM orders o
     JOIN users u ON u.id = o.user_id
     WHERE o.payment_retry_token = $1
       AND o.payment_retry_expires IS NOT NULL
       AND o.payment_retry_expires > NOW()
     LIMIT 1`,
    [await hashSecret(token)]
  )

  const order = result.rows[0]
  if (!order) {
    throw new Error("This payment link is invalid or expired.")
  }

  return restartMolliePaymentForExistingOrder(order)
}

async function restartMolliePaymentForExistingOrder(order: OrderWithCustomerRow) {
  if (order.payment_method !== "mollie") {
    throw new Error("This order is not eligible for online payment.")
  }

  if (order.payment_status === "paid") {
    return { kind: "paid" as const, orderNumber: order.order_number }
  }

  if (!(await isMollieConfigured())) throw new Error("Mollie unavailable")
  const { currency } = await getCompanySettings()
  const result = await withLockedOrder(order.id, async (client, current) => {
    if (current.payment_status === "paid") return { kind: "paid" as const, orderNumber: current.order_number }
    if (current.status !== "processing" && current.status !== "cancelled") throw new Error("Order cannot be retried.")
    if (!current.payment_provider_id && current.payment_status === "pending") {
      throw new Error("Payment setup is still in progress.")
    }
    if (current.payment_provider_id) {
      const existing = await getMolliePayment(current.payment_provider_id, current.payment_mode)
      await verifyPayment(current, existing)
      const status = mapMollieStatus(existing.status)
      if (status === "paid") return { kind: "paid" as const, orderNumber: current.order_number }
      if (status === "pending") {
        const checkoutUrl = existing.checkoutUrl
        if (!checkoutUrl || current.status !== "processing") throw new Error("Payment is already in progress.")
        return { kind: "redirect" as const, checkoutUrl }
      }
    }

    if (current.status === "cancelled") {
      if (current.payment_status === "pending") throw new Error("Order was cancelled.")
      const { rows } = await client.query<{ product_id: string; variant_id: string | null; variant_label: string; quantity: number }>(
        "SELECT product_id, variant_id, variant_label, quantity FROM order_items WHERE order_id=$1 ORDER BY product_id, variant_id",
        [order.id]
      )
      if (!rows.length) throw new Error("Order has no items.")
      for (const item of rows) {
        if (item.variant_id) {
          const variant = await client.query(
            "UPDATE product_variants SET stock=stock-$2, updated_at=NOW() WHERE id=$1 AND stock >= $2 AND product_id=$3",
            [item.variant_id, item.quantity, item.product_id]
          )
          if (!variant.rowCount) throw new Error("Variant is no longer available.")
        } else if (item.variant_label) {
          throw new Error("Variant is no longer available.")
        }
        const product = await client.query(
          "UPDATE products SET stock=stock-$2, updated_at=NOW() WHERE id=$1 AND stock >= $2",
          [item.product_id, item.quantity]
        )
        if (!product.rowCount) throw new Error("Product is no longer available.")
      }
    }

    const payment = await createMollieHostedPayment({
      orderId: current.id,
      orderNumber: current.order_number,
      total: Number(current.total),
      currency,
      customerName: order.user_name,
      customerEmail: order.user_email,
      shippingAddress: current.shipping_address,
    })
    await attachMolliePaymentToOrder(order.id, payment, client)
    return { kind: "redirect" as const, checkoutUrl: payment.checkoutUrl }
  })
  if (result.kind === "paid") await syncMolliePaymentForOrder(order.order_number)
  return result
}

export async function restartMolliePaymentForUserOrder(orderNumber: string, userId: string) {
  const order = await getOrderWithCustomerForUser(orderNumber, userId)
  if (!order) {
    throw new Error("Order not found.")
  }

  return restartMolliePaymentForExistingOrder(order)
}
