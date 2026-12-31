import { after, NextResponse } from "next/server"
import { z } from "zod"
import { getSessionUser } from "@/lib/auth"
import { getUserAddresses } from "@/lib/services/addresses.service"
import { getCompanySettings } from "@/lib/services/company.service"
import { getCountryLabel, getShopDeliveryCountries, isCountryDeliverable, normalizeCountryCode } from "@/lib/services/delivery-countries.service"
import { addOutboxEmail } from "@/lib/services/email-outbox.service"
import { buildGuestActivationEmail, buildNewOrderNotificationEmail } from "@/lib/services/email-templates.service"
import { createMollieHostedPayment, isMollieConfigured } from "@/lib/services/payments/mollie.service"
import { deliverOrderConfirmation, attachMolliePaymentToOrder, createOrderFromCart, createOrderFromLineItems, markOrderPaymentRetryRequired } from "@/lib/services/orders.service"
import { getOrCreatePendingCustomerByEmail, setResetToken } from "@/lib/services/users.service"
import { futureDate, generateToken } from "@/lib/tokens"
import { getPublicAppUrl } from "@/lib/public-url"

const checkoutItems = z.array(z.object({
  productId: z.string().uuid(),
  variantId: z.string().optional(),
  quantity: z.number().int().min(1),
})).min(1)

const authenticatedSchema = z.object({
  checkoutKey: z.string().uuid(),
  expectedShippingCost: z.number().nonnegative(),
  addressId: z.string().uuid(),
  items: checkoutItems,
  discountCode: z.string().min(1).optional(),
  paymentMethod: z.enum(["cod", "mollie"]).optional().default("cod"),
})

const guestSchema = z.object({
  checkoutKey: z.string().uuid(),
  expectedShippingCost: z.number().nonnegative(),
  email: z.string().email(),
  name: z.string().min(2),
  phone: z.string().min(3),
  street: z.string().min(2),
  city: z.string().min(2),
  state: z.string().optional().default(""),
  zip: z.string().min(2),
  country: z.string().min(2),
  discountCode: z.string().min(1).optional(),
  paymentMethod: z.enum(["cod", "mollie"]).optional().default("cod"),
  items: checkoutItems,
})

async function sendNewOrderNotification(params: {
  toEmail: string
  customerName: string
  customerEmail: string
  orderNumber: string
  total: number
  currency: "EUR" | "USD"
  shippingAddress: string
  paymentMethod: "cod" | "mollie"
  items: {
    name: string
    variantLabel: string
    quantity: number
    price: number
  }[]
  discountCode?: string | null
  discountAmount?: number
}) {
  if (!params.toEmail.trim()) return

  const notificationEmail = await buildNewOrderNotificationEmail({
    customerName: params.customerName,
    customerEmail: params.customerEmail,
    orderNumber: params.orderNumber,
    total: params.total,
    currency: params.currency,
    shippingAddress: params.shippingAddress,
    paymentMethod: params.paymentMethod,
    items: params.items,
    discountCode: params.discountCode,
    discountAmount: params.discountAmount,
  })

  await addOutboxEmail({
    toEmail: params.toEmail,
    subject: notificationEmail.subject,
    body: notificationEmail.text,
    html: notificationEmail.html,
    attachments: notificationEmail.attachments,
    replyTo: params.customerEmail,
  })
}

function runAfterResponse(task: () => Promise<void>) {
  after(async () => {
    try {
      await task()
    } catch (error) {
      console.error("Deferred checkout task failed", error)
    }
  })
}

export async function POST(request: Request) {
  const sessionUser = await getSessionUser()

  try {
    const rawBody = await request.json().catch(() => ({}))
    const allowedCountries = await getShopDeliveryCountries()
    const company = await getCompanySettings()
    const enabledPaymentMethods = company.paymentMethods.length > 0 ? company.paymentMethods : ["cod"]
    const mollieSelected =
      rawBody && typeof rawBody === "object" && "paymentMethod" in rawBody && rawBody.paymentMethod === "mollie"

    if (mollieSelected && !(await isMollieConfigured())) {
      return NextResponse.json({ error: "Mollie is not configured yet." }, { status: 400 })
    }

    if (sessionUser) {
      const body = authenticatedSchema.parse(rawBody)
      const addresses = await getUserAddresses(sessionUser.id)
      const selectedAddress = addresses.find(address => address.id === body.addressId)
      if (!selectedAddress) {
        return NextResponse.json({ error: "No shipping address available" }, { status: 400 })
      }
      const { street, city, state, zip, country } = selectedAddress
      const shippingAddress = [street, city, [state, zip].filter(Boolean).join(" "), country].filter(Boolean).join(", ")
      if (!enabledPaymentMethods.includes(body.paymentMethod)) {
        return NextResponse.json({ error: "Selected payment method is not available." }, { status: 400 })
      }

      const shippingCountry = normalizeCountryCode(country)
      if (!isCountryDeliverable(shippingCountry, allowedCountries)) {
        return NextResponse.json({ error: "Delivery is not available for this country." }, { status: 400 })
      }

      const order = await createOrderFromCart(sessionUser.id, shippingAddress, {
        checkoutKey: body.checkoutKey,
        expectedShippingCost: body.expectedShippingCost,
        discountCode: body.discountCode,
        shippingCountry,
        shippingState: state ?? "",
        expectedItems: body.items,
        paymentMethod: body.paymentMethod,
      })

      if (body.paymentMethod === "mollie") {
        try {
          const molliePayment = await createMollieHostedPayment({
            orderId: order.id,
            orderNumber: order.orderNumber,
            total: order.total,
            currency: company.currency,
            customerName: sessionUser.name,
            customerEmail: sessionUser.email,
            shippingAddress,
          })
          await attachMolliePaymentToOrder(order.id, molliePayment)

          runAfterResponse(async () => {
            await sendNewOrderNotification({
              toEmail: company.orderNotificationEmail,
              customerName: sessionUser.name,
              customerEmail: sessionUser.email,
              orderNumber: order.orderNumber,
              total: order.total,
              currency: company.currency,
              shippingAddress,
              paymentMethod: body.paymentMethod,
              items: order.items,
              discountCode: order.discountCode,
              discountAmount: order.discountAmount,
            })
          })

          return NextResponse.json({
            ok: true,
            orderNumber: order.orderNumber,
            total: order.total,
            subtotal: order.subtotal,
            discountCode: order.discountCode,
            discountAmount: order.discountAmount,
            redirectUrl: molliePayment.checkoutUrl,
          })
        } catch {
          await markOrderPaymentRetryRequired(order.id, "failed")

          return NextResponse.json({
            ok: true,
            orderNumber: order.orderNumber,
            total: order.total,
            subtotal: order.subtotal,
            discountCode: order.discountCode,
            discountAmount: order.discountAmount,
            redirectPath: `/checkout/cancelled?order=${encodeURIComponent(order.orderNumber)}&provider=mollie&recovery=1`,
          })
        }
      }

      runAfterResponse(async () => {
        await Promise.all([
          deliverOrderConfirmation(order.id),
          sendNewOrderNotification({
            toEmail: company.orderNotificationEmail,
            customerName: sessionUser.name,
            customerEmail: sessionUser.email,
            orderNumber: order.orderNumber,
            total: order.total,
            currency: company.currency,
            shippingAddress,
            paymentMethod: body.paymentMethod,
            items: order.items,
            discountCode: order.discountCode,
            discountAmount: order.discountAmount,
          }),
        ])
      })

      return NextResponse.json({
        ok: true,
        orderNumber: order.orderNumber,
        total: order.total,
        subtotal: order.subtotal,
        discountCode: order.discountCode,
        discountAmount: order.discountAmount,
      })
    }

    const body = guestSchema.parse(rawBody)
    if (!enabledPaymentMethods.includes(body.paymentMethod)) {
      return NextResponse.json({ error: "Selected payment method is not available." }, { status: 400 })
    }
    const guestCountryCode = normalizeCountryCode(body.country)
    if (!isCountryDeliverable(guestCountryCode, allowedCountries)) {
      return NextResponse.json({ error: "Delivery is not available for this country." }, { status: 400 })
    }

    const customer = await getOrCreatePendingCustomerByEmail(body.email, body.name)
    const shippingAddress = [body.street, body.city, [body.state, body.zip].filter(Boolean).join(" "), getCountryLabel(guestCountryCode)].filter(Boolean).join(", ")

    const order = await createOrderFromLineItems(customer.id, body.items, shippingAddress, {
      checkoutKey: body.checkoutKey,
      expectedShippingCost: body.expectedShippingCost,
      discountCode: body.discountCode,
      shippingCountry: guestCountryCode,
      shippingState: body.state,
      paymentMethod: body.paymentMethod,
    })

    if (body.paymentMethod === "mollie") {
      try {
        const molliePayment = await createMollieHostedPayment({
          orderId: order.id,
          orderNumber: order.orderNumber,
          total: order.total,
          currency: company.currency,
          customerName: customer.name,
          customerEmail: customer.email,
          shippingAddress,
        })
        await attachMolliePaymentToOrder(order.id, molliePayment)

        runAfterResponse(async () => {
          await sendNewOrderNotification({
            toEmail: company.orderNotificationEmail,
            customerName: customer.name,
            customerEmail: customer.email,
            orderNumber: order.orderNumber,
            total: order.total,
            currency: company.currency,
            shippingAddress,
            paymentMethod: body.paymentMethod,
            items: order.items,
            discountCode: order.discountCode,
            discountAmount: order.discountAmount,
          })
        })

        return NextResponse.json({
          ok: true,
          orderNumber: order.orderNumber,
          total: order.total,
          subtotal: order.subtotal,
          discountCode: order.discountCode,
          discountAmount: order.discountAmount,
          redirectUrl: molliePayment.checkoutUrl,
        })
      } catch {
        await markOrderPaymentRetryRequired(order.id, "failed")

        return NextResponse.json({
          ok: true,
          orderNumber: order.orderNumber,
          total: order.total,
          subtotal: order.subtotal,
          discountCode: order.discountCode,
          discountAmount: order.discountAmount,
          redirectPath: `/checkout/cancelled?order=${encodeURIComponent(order.orderNumber)}&provider=mollie&recovery=1`,
        })
      }
    }

    let setupLink: string | undefined
    let setupToken: string | null = null
    let setupTokenExpiresAt: Date | null = null
    if (!customer.emailVerified) {
      setupToken = generateToken()
      setupTokenExpiresAt = futureDate(60 * 24)

      const origin = await getPublicAppUrl()
      setupLink = `${origin}/reset-password?token=${setupToken}`
    }

    runAfterResponse(async () => {
      const confirmationEmailPromise = deliverOrderConfirmation(order.id)

      const notificationPromise = sendNewOrderNotification({
        toEmail: company.orderNotificationEmail,
        customerName: customer.name,
        customerEmail: customer.email,
        orderNumber: order.orderNumber,
        total: order.total,
        currency: company.currency,
        shippingAddress,
        paymentMethod: body.paymentMethod,
        items: order.items,
        discountCode: order.discountCode,
        discountAmount: order.discountAmount,
      })

      const activationEmailPromise =
        !customer.emailVerified && setupToken && setupTokenExpiresAt && setupLink
          ? (async () => {
              await setResetToken(customer.id, setupToken!, setupTokenExpiresAt!)
              return buildGuestActivationEmail({
                name: customer.name,
                orderNumber: order.orderNumber,
                setupUrl: setupLink!,
              })
            })()
          : Promise.resolve(null)

      const [, activationEmail] = await Promise.all([
        confirmationEmailPromise,
        activationEmailPromise,
        notificationPromise,
      ])

      if (activationEmail) {
        await addOutboxEmail({
          toEmail: customer.email,
          subject: activationEmail.subject,
          body: activationEmail.text,
          html: activationEmail.html,
          attachments: activationEmail.attachments,
        })
      }
    })

    return NextResponse.json({
      ok: true,
      orderNumber: order.orderNumber,
      total: order.total,
      subtotal: order.subtotal,
      discountCode: order.discountCode,
      discountAmount: order.discountAmount,
      accountPendingActivation: !customer.emailVerified,
      setupLink: process.env.NODE_ENV === "production" ? undefined : setupLink,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Checkout failed"
    if (message === "Duplicate checkout" || message === "Shipping changed" || message === "Shipping unavailable") {
      return NextResponse.json({ error: message }, { status: 409 })
    }
    const safe = /^(Discount |This discount |Minimum eligible total |Cart |Only [0-9]+ of |One or more products are invalid)/.test(message) || message.endsWith(" is sold out")
    return NextResponse.json({ error: safe ? message : "Checkout failed" }, { status: 400 })
  }
}
