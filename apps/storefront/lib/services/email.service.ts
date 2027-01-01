import "server-only"

import { sandbox } from "@/lib/sandbox"
import { lookup } from "node:dns/promises"
import { readConnection, type SmtpConfig } from "@/lib/services/connections.service"
import nodemailer from "nodemailer"

type EmailPayload = {
  toEmail: string
  subject: string
  body: string
  html?: string
  replyTo?: string
  attachments?: {
    filename: string
    content: Buffer
    contentType: string
    cid?: string
  }[]
}

export async function sendTransactionalEmail(payload: EmailPayload) {
  const config = await mailConfig()
  if (!config?.enabled) return { sent: false as const }
  return deliver(config, payload)
}

export async function sendTestEmail(toEmail: string) {
  const config = await mailConfig()
  if (!config) throw new Error("SMTP unavailable")
  return deliver(config, { toEmail, subject: "SMTP test", body: "SMTP OK" })
}

async function mailConfig(): Promise<SmtpConfig | null> {
  if (!sandbox()) return readConnection("smtp")
  const { getCompanySettings } = await import("./company.service")
  const shop = await getCompanySettings()
  const host = new URL(shop.publicUrl).hostname
  if (!host.endsWith(".localhost")) throw Error("Local shop required")
  return {
    provider: "smtp",
    enabled: true,
    host: "127.0.0.1",
    port: 11025,
    secure: false,
    fromName: shop.name,
    fromAddress: host.split(".")[0] + "@example.test",
    user: "",
    pass: "",
  }
}

async function deliver(config: SmtpConfig, payload: EmailPayload) {
  const transporter = sandbox()
    ? nodemailer.createTransport({
        host: "127.0.0.1",
        port: 11025,
        ignoreTLS: true,
        connectionTimeout: 2000,
        greetingTimeout: 2000,
        socketTimeout: 3000,
      })
    : await publicTransport(config)
  await transporter.sendMail({
    from: { name: config.fromName, address: config.fromAddress },
    to: payload.toEmail,
    replyTo: payload.replyTo,
    subject: payload.subject,
    text: payload.body,
    html: payload.html,
    attachments: payload.attachments,
  })
  return { sent: true as const }
}

async function publicTransport(config: SmtpConfig) {
  const { address } = await lookup(config.host, { family: 4 })
  // Pin the validated address while verifying TLS against the original hostname.
  if (
    /^(0|10|127|169\.254|172\.(1[6-9]|2\d|3[01])|192\.(0|168)|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])|198\.(18|19)|22[4-9]|23\d|24\d|25\d)\./.test(
      address,
    )
  ) {
    throw new Error("Public SMTP host required")
  }
  return nodemailer.createTransport({
    host: address,
    port: config.port,
    secure: config.secure,
    requireTLS: !config.secure,
    tls: { servername: config.host },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 20000,
    auth: { user: config.user, pass: config.pass },
  })
}
