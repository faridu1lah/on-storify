import "server-only"

import sharp from "sharp"
import { formatPrice } from "@/lib/money"
import { getCompanySettings } from "@/lib/services/company.service"
import { getUploadedImageAsset } from "@/lib/services/uploads.service"
import { createTranslator } from "next-intl"
import { getMessagesForLocale, normalizeSiteLanguage } from "@/i18n/config"
import { getTranslations } from "next-intl/server"

type EmailTemplateResult = {
  subject: string
  text: string
  html: string
  attachments?: {
    filename: string
    content: Buffer
    contentType: string
    cid?: string
  }[]
}

type EmailSection = {
  label: string
  value: string
  actionLabel?: string
  actionUrl?: string
}

type EmailTemplateInput = {
  subject: string
  eyebrow: string
  title: string
  intro: string
  buttonLabel?: string
  buttonUrl?: string
  sections?: EmailSection[]
  note?: string
}

const EMAIL_SANS_STACK = "-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,'Helvetica Neue',sans-serif"

function slugifyFilePart(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;")
}

function escapeHtmlWithBreaks(value: string) {
  return escapeHtml(value).replaceAll("\n", "<br />")
}

async function renderEmailTemplate(input: EmailTemplateInput): Promise<EmailTemplateResult> {
  const shop = await getCompanySettings()
  const logoAsset = shop.logoImageId ? await getUploadedImageAsset(shop.logoImageId) : null
  const emailLogoData = logoAsset ? await sharp(logoAsset.data).png().toBuffer() : null
  const logoCid = logoAsset ? "shop-logo@storefront" : null
  const logoFilename = logoAsset ? `${slugifyFilePart(shop.name) || "store"}-logo.png` : null
  const logoMarkup = logoCid
    ? `
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom:24px;">
        <tr>
          <td align="center">
            <img src="cid:${logoCid}" alt="${escapeHtml(shop.name)} logo" style="max-height:56px;width:auto;display:block;margin:0 auto;" />
          </td>
        </tr>
      </table>
    `
    : `
      <div style="margin:0 auto 24px;text-align:center;font-family:${EMAIL_SANS_STACK};font-size:22px;font-weight:800;letter-spacing:0.04em;color:#ffffff;">
        ${escapeHtml(shop.name)}
      </div>
    `
  const sections = input.sections ?? []
  const safeShopName = escapeHtml(shop.name)
  const safeDescription = escapeHtml(shop.description)
  const safeEyebrow = escapeHtml(input.eyebrow)
  const safeTitle = escapeHtml(input.title)
  const safeIntro = escapeHtml(input.intro)
  const safeNote = input.note ? escapeHtml(input.note) : ""
  const safeButtonLabel = input.buttonLabel ? escapeHtml(input.buttonLabel) : ""
  const safeButtonUrl = input.buttonUrl ? escapeHtml(input.buttonUrl) : ""

  const sectionsHtml = sections
    .map(
      (section) => `
        <tr>
          <td style="padding:16px 0;border-top:1px solid #eadfda;">
            <div style="font-family:${EMAIL_SANS_STACK};font-size:11px;font-weight:700;letter-spacing:0.18em;text-transform:uppercase;color:#8f7a72;">${escapeHtml(section.label)}</div>
            <div style="margin-top:6px;font-family:${EMAIL_SANS_STACK};font-size:16px;font-weight:500;line-height:1.7;color:#241a16;">${escapeHtmlWithBreaks(section.value)}</div>
            ${section.actionLabel && section.actionUrl ? `<a href="${escapeHtml(section.actionUrl)}" style="display:inline-block;margin-top:10px;color:${shop.primaryColor};font-family:${EMAIL_SANS_STACK};font-size:14px;font-weight:700;text-decoration:underline;">${escapeHtml(section.actionLabel)}</a>` : ""}
          </td>
        </tr>
      `
    )
    .join("")

  const socialLinks = Object.entries(shop.socialLinks)
    .filter(([, url]) => Boolean(url))
    .map(
      ([label, url]) =>
        `<a href="${escapeHtml(url)}" style="margin-right:12px;color:${shop.primaryColor};text-decoration:none;text-transform:capitalize;font-family:${EMAIL_SANS_STACK};font-weight:600;">${escapeHtml(label)}</a>`
    )
    .join("")

  const html = `
    <div style="margin:0;padding:8px 0;background:transparent;font-family:${EMAIL_SANS_STACK};color:#241a16;">
      ${logoMarkup}
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:640px;margin:0 auto;background:#fffaf7;border:1px solid #eadfda;border-radius:20px;overflow:hidden;">
        <tr>
          <td style="padding:24px 24px 18px;background:linear-gradient(135deg, ${shop.primaryColor} 0%, #2a161d 100%);color:#ffffff;">
            <div style="font-family:${EMAIL_SANS_STACK};font-size:11px;font-weight:700;letter-spacing:0.22em;text-transform:uppercase;color:${shop.accentColor};">${safeEyebrow}</div>
            <h1 style="margin:12px 0 10px;font-family:${EMAIL_SANS_STACK};font-size:34px;line-height:1.12;font-weight:800;letter-spacing:-0.02em;color:#ffffff;">${safeTitle}</h1>
            <p style="margin:0;font-family:${EMAIL_SANS_STACK};font-size:18px;line-height:1.65;font-weight:500;color:rgba(255,255,255,0.9);">${safeIntro}</p>
          </td>
        </tr>
        <tr>
          <td style="padding:22px 24px 8px;">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
              ${sectionsHtml}
            </table>
            ${
              input.buttonLabel && input.buttonUrl
                ? `<div style="padding:24px 0 12px;">
                    <a href="${safeButtonUrl}" style="display:inline-block;padding:15px 24px;border-radius:999px;background:${shop.primaryColor};color:#ffffff;text-decoration:none;font-family:${EMAIL_SANS_STACK};font-size:14px;font-weight:800;letter-spacing:0.08em;text-transform:uppercase;">${safeButtonLabel}</a>
                  </div>`
                : ""
            }
            ${
              safeNote
                ? `<p style="margin:8px 0 0;font-family:${EMAIL_SANS_STACK};font-size:14px;line-height:1.7;color:#6b5a55;">${safeNote}</p>`
                : ""
            }
          </td>
        </tr>
        <tr>
          <td style="padding:16px 24px 20px;border-top:1px solid #eadfda;">
            <p style="margin:0 0 10px;font-family:${EMAIL_SANS_STACK};font-size:12px;line-height:1.7;color:#8f7a72;">${safeShopName}. ${safeDescription}</p>
            ${socialLinks ? `<div style="font-family:${EMAIL_SANS_STACK};font-size:12px;line-height:1.7;">${socialLinks}</div>` : ""}
          </td>
        </tr>
      </table>
    </div>
  `

  const text = [
    shop.name,
    input.eyebrow,
    input.title,
    "",
    input.intro,
    "",
    ...sections.flatMap((section) => [`${section.label}: ${section.value}`, ...(section.actionLabel && section.actionUrl ? [`${section.actionLabel}: ${section.actionUrl}`] : [])]),
    input.buttonLabel && input.buttonUrl ? "" : "",
    input.buttonLabel && input.buttonUrl ? `${input.buttonLabel}: ${input.buttonUrl}` : "",
    input.note ? "" : "",
    input.note ?? "",
  ]
    .filter(Boolean)
    .join("\n")

  return {
    subject: input.subject,
    text,
    html,
    attachments: logoAsset
      ? [
          {
            filename: logoFilename ?? "store-logo.img",
            content: emailLogoData!,
            contentType: "image/png",
            cid: logoCid ?? undefined,
          },
        ]
      : undefined,
  }
}

export async function buildVerificationEmail(params: { name: string; verificationUrl: string }) {
  const shop = await getCompanySettings()
  const t = await getTranslations("email")
  return renderEmailTemplate({
    subject: t("verification.subject", { shopName: shop.name }),
    eyebrow: t("accountUpdate"),
    title: t("verification.title", { name: params.name }),
    intro: t("verification.intro"),
    buttonLabel: t("verification.button"),
    buttonUrl: params.verificationUrl,
    sections: [
      { label: t("nextStep"), value: t("verification.nextStep") },
    ],
    note: t("verification.note"),
  })
}

export async function buildPasswordResetEmail(params: { name: string; resetUrl: string }) {
  const shop = await getCompanySettings()
  const t = await getTranslations("email")
  return renderEmailTemplate({
    subject: t("passwordReset.subject", { shopName: shop.name }),
    eyebrow: t("accountUpdate"),
    title: t("passwordReset.title"),
    intro: params.name ? t("passwordReset.introNamed", { name: params.name }) : t("passwordReset.intro"),
    buttonLabel: t("passwordReset.button"),
    buttonUrl: params.resetUrl,
    sections: [
      { label: t("security"), value: t("passwordReset.security") },
    ],
    note: t("passwordReset.note"),
  })
}

export async function buildGuestActivationEmail(params: { name: string; orderNumber: string; setupUrl: string }) {
  const t = await getTranslations("email")
  return renderEmailTemplate({
    subject: t("activation.subject", { orderNumber: params.orderNumber }),
    eyebrow: t("accountUpdate"),
    title: t("activation.title"),
    intro: t("activation.intro", { name: params.name }),
    buttonLabel: t("activation.button"),
    buttonUrl: params.setupUrl,
    sections: [
      { label: t("orderNumber"), value: params.orderNumber },
      { label: t("access"), value: t("activation.access") },
    ],
    note: t("activation.note"),
  })
}

export async function buildOrderConfirmationEmail(params: {
  name: string
  orderNumber: string
  total: number
  currency: "EUR" | "USD"
  shippingAddress: string
  items: {
    name: string
    variantLabel: string
    quantity: number
    price: number
  }[]
  discountCode?: string | null
  discountAmount?: number
}) {
  const shop = await getCompanySettings()
  const locale = normalizeSiteLanguage(shop.defaultLanguage)
  const t = createTranslator({ locale, messages: getMessagesForLocale(locale), namespace: "email" })
  const sections: EmailSection[] = [
    { label: t("orderNumber"), value: params.orderNumber },
    { label: t("orderStatus"), value: t("status.processing") },
    { label: t("deliveryAddress"), value: params.shippingAddress },
    { label: t("orderTotal"), value: formatPrice(params.total, params.currency, locale) },
  ]

  if (params.discountCode && (params.discountAmount ?? 0) > 0) {
    sections.splice(3, 0, {
      label: t("discount"),
      value: `${params.discountCode} (-${formatPrice(params.discountAmount ?? 0, params.currency, locale)})`,
    })
  }

  const orderItemsText =
    params.items.length > 0
      ? params.items
          .map(
            (item) =>
              `${item.quantity}x ${item.name}${item.variantLabel ? ` (${item.variantLabel})` : ""} - ${formatPrice(item.price * item.quantity, params.currency, locale)}`
          )
          .join("\n")
      : ""

  return renderEmailTemplate({
    subject: t("confirmation.subject", { orderNumber: params.orderNumber }),
    eyebrow: t("confirmation.eyebrow"),
    title: t("confirmation.title"),
    intro: t("confirmation.intro", { name: params.name }),
    sections: orderItemsText
      ? [
          ...sections,
          { label: t("products"), value: orderItemsText },
        ]
      : sections,
    note: t("confirmation.note"),
  })
}

export async function buildNewOrderNotificationEmail(params: {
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
  const shop = await getCompanySettings()
  const locale = normalizeSiteLanguage(shop.defaultLanguage)
  const t = await getTranslations("email")
  const sections: EmailSection[] = [
    { label: t("orderNumber"), value: params.orderNumber },
    { label: t("customer"), value: `${params.customerName}\n${params.customerEmail}` },
    { label: t("paymentMethod"), value: params.paymentMethod === "mollie" ? "Mollie" : t("cashOnDelivery") },
    { label: t("deliveryAddress"), value: params.shippingAddress },
    { label: t("orderTotal"), value: formatPrice(params.total, params.currency, locale) },
  ]

  if (params.discountCode && (params.discountAmount ?? 0) > 0) {
    sections.splice(4, 0, {
      label: t("discount"),
      value: `${params.discountCode} (-${formatPrice(params.discountAmount ?? 0, params.currency, locale)})`,
    })
  }

  const orderItemsText =
    params.items.length > 0
      ? params.items
          .map(
            (item) =>
              `${item.quantity}x ${item.name}${item.variantLabel ? ` (${item.variantLabel})` : ""} - ${formatPrice(item.price * item.quantity, params.currency, locale)}`
          )
          .join("\n")
      : ""

  return renderEmailTemplate({
    subject: t("newOrder.subject", { orderNumber: params.orderNumber }),
    eyebrow: t("newOrder.eyebrow"),
    title: t("newOrder.title"),
    intro: t("newOrder.intro"),
    sections: orderItemsText
      ? [
          ...sections,
          { label: t("products"), value: orderItemsText },
        ]
      : sections,
    note: t("newOrder.note"),
  })
}

export async function buildOrderStatusEmail(params: {
  name: string
  orderNumber: string
  status: "processing" | "shipped" | "delivered" | "cancelled"
  trackingUrl?: string | null
  reviewProducts?: { name: string; url: string }[]
}) {
  const t = await getTranslations("email")
  const statusLabels = {
    processing: t("status.processing"),
    shipped: t("status.shipped"),
    delivered: t("status.delivered"),
    cancelled: t("status.cancelled"),
  } as const

  const intros = {
    processing: t("statusIntro.processing"),
    shipped: t("statusIntro.shipped"),
    delivered: t("statusIntro.delivered"),
    cancelled: t("statusIntro.cancelled"),
  } as const

  const sections: EmailSection[] = [
    { label: t("orderNumber"), value: params.orderNumber },
    { label: t("currentStatus"), value: statusLabels[params.status] },
    ...(params.status === "delivered" ? (params.reviewProducts ?? []).map((product) => ({ label: product.name, value: t("statusUpdate.reviewPrompt"), actionLabel: t("statusUpdate.writeReview"), actionUrl: product.url })) : []),
  ]

  return renderEmailTemplate({
    subject: t("statusUpdate.subject", { orderNumber: params.orderNumber }),
    eyebrow: t("statusUpdate.eyebrow"),
    title: statusLabels[params.status],
    intro: t("statusUpdate.intro", { name: params.name, statusIntro: intros[params.status] }),
    sections,
    buttonLabel: params.status === "shipped" && params.trackingUrl ? t("statusUpdate.track") : undefined,
    buttonUrl: params.status === "shipped" ? params.trackingUrl || undefined : undefined,
    note: params.status === "shipped" && params.trackingUrl ? t("statusUpdate.trackingNote") : params.status === "delivered" && params.reviewProducts?.length ? t("statusUpdate.reviewNote") : undefined,
  })
}

export async function buildPaymentRetryEmail(params: {
  name: string
  orderNumber: string
  retryUrl: string
  reason: "failed" | "canceled" | "expired"
}) {
  const t = await getTranslations("email")
  const reasonLabels = {
    failed: t("paymentRetry.reason.failed"),
    canceled: t("paymentRetry.reason.canceled"),
    expired: t("paymentRetry.reason.expired"),
  } as const

  return renderEmailTemplate({
    subject: t("paymentRetry.subject", { orderNumber: params.orderNumber }),
    eyebrow: t("paymentRetry.eyebrow"),
    title: t("paymentRetry.title"),
    intro: t("paymentRetry.intro", { name: params.name }),
    buttonLabel: t("paymentRetry.button"),
    buttonUrl: params.retryUrl,
    sections: [
      { label: t("orderNumber"), value: params.orderNumber },
      { label: t("paymentStatus"), value: reasonLabels[params.reason] },
    ],
    note: t("paymentRetry.note"),
  })
}

export async function buildNewsletterDiscountEmail(params: {
  discountCode: string
  discountType: "percent" | "fixed"
  discountValue: number
  minTotal: number | null
  collectionTitle: string | null
}) {
  const shop = await getCompanySettings()
  const locale = normalizeSiteLanguage(shop.defaultLanguage)
  const t = await getTranslations("email")
  const offer = params.discountType === "percent"
    ? `${params.discountValue}%`
    : formatPrice(params.discountValue, shop.currency, locale)

  return renderEmailTemplate({
    subject: t("newsletter.subject", { shopName: shop.name }),
    eyebrow: t("newsletter.eyebrow"),
    title: t("newsletter.title", { offer }),
    intro: t("newsletter.intro"),
    sections: [
      { label: t("newsletter.discountCode"), value: params.discountCode },
      ...(params.collectionTitle ? [{ label: t("newsletter.collection"), value: params.collectionTitle }] : []),
      ...(params.minTotal != null ? [{ label: t("newsletter.minimumOrder"), value: formatPrice(params.minTotal, shop.currency, locale) }] : []),
    ],
    note: t("newsletter.note"),
  })
}

export async function buildContactMessageEmail(params: {
  senderName: string
  senderEmail: string
  senderPhone?: string
  subject: string
  message: string
}) {
  const t = await getTranslations("email")
  return renderEmailTemplate({
    subject: t("contactMessage.subject", { subject: params.subject }),
    eyebrow: t("contactMessage.eyebrow"),
    title: params.subject,
    intro: t("contactMessage.intro", { name: params.senderName }),
    sections: [
      { label: t("name"), value: params.senderName },
      { label: t("email"), value: params.senderEmail },
      { label: t("phone"), value: params.senderPhone || "-" },
      { label: t("message"), value: params.message },
    ],
    note: t("contactMessage.note"),
  })
}

export async function buildContactAutoReplyEmail(params: {
  senderName: string
  subject: string
  message: string
}) {
  const t = await getTranslations("email")
  return renderEmailTemplate({
    subject: t("contactReply.subject", { subject: params.subject }),
    eyebrow: t("contactReply.eyebrow"),
    title: t("contactReply.title"),
    intro: t("contactReply.intro", { name: params.senderName }),
    sections: [
      { label: t("subject"), value: params.subject },
      { label: t("contactReply.yourMessage"), value: params.message },
    ],
    note: t("contactReply.note"),
  })
}
