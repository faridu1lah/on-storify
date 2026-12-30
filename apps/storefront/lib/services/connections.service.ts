import "server-only"
import { z } from "zod"
import { query } from "@/lib/db"
import { encryptSecret, decryptSecret } from "@/lib/secrets"

const common = { enabled: z.boolean() }
const text = z.string().trim().min(1).max(254).regex(/^[^\r\n]+$/)
export const connectionSchema = z.discriminatedUnion("provider", [
  z.object({
    ...common, provider: z.literal("mollie"), mode: z.enum(["test", "live"]),
    testKey: z.string().trim().max(256).regex(/^(test_[a-zA-Z0-9]+)?$/),
    liveKey: z.string().trim().max(256).regex(/^(live_[a-zA-Z0-9]+)?$/),
  }),
  z.object({
    ...common, provider: z.literal("smtp"),
    host: text.toLowerCase().pipe(z.hostname()), port: z.number().int().min(1).max(65535),
    secure: z.boolean(), user: text, pass: z.string().max(1024),
    fromName: text, fromAddress: z.email().max(254),
  }),
])

type Connection = z.infer<typeof connectionSchema>
export type SmtpConfig = Extract<Connection, { provider: "smtp" }>
type Provider = Connection["provider"]

function environmentConnection(provider: Provider) {
  if (process.env.PLATFORM_DATABASE_READ_URL) return null
  const key = process.env.MOLLIE_API_KEY?.trim()
  const live = key?.startsWith("live_")
  const port = Number(process.env.SMTP_PORT?.trim() || 587)
  const parsed = connectionSchema.safeParse(provider === "mollie" ? {
    provider, enabled: true, mode: live ? "live" : "test",
    liveKey: live ? key : "", testKey: live ? "" : key,
  } : {
    provider, enabled: true, host: process.env.SMTP_HOST, port,
    secure: process.env.SMTP_SECURE === "true" || port === 465,
    user: process.env.SMTP_USER, pass: process.env.SMTP_PASS,
    fromName: process.env.EMAIL_FROM_NAME?.trim() || "Storefront",
    fromAddress: process.env.EMAIL_FROM_ADDRESS?.trim(),
  })
  if (!parsed.success) return null
  const config = parsed.data
  if (config.provider === "smtp" ? !config.pass.trim() : !key) return null
  return config
}

export async function readConnection<P extends Provider>(provider: P) {
  const { rows } = await query<{ enabled: boolean; secret: string }>(
    "SELECT enabled, config->>'secret' AS secret FROM integration_settings WHERE provider = $1", [provider]
  )
  if (!rows[0]) {
    const fallback = environmentConnection(provider)
    return fallback ? { ...fallback as Extract<Connection, { provider: P }>, fromEnv: true } : null
  }
  const config = connectionSchema.parse(JSON.parse(await decryptSecret(rows[0].secret)))
  if (config.provider !== provider || config.enabled !== rows[0].enabled) throw new Error("Invalid connection")
  return { ...config as Extract<Connection, { provider: P }>, fromEnv: false }
}

export function publicConnection(config: Connection & { fromEnv?: boolean }) {
  const source = config.fromEnv ? { fromEnv: true } : environmentConnection(config.provider) ? { hasFallback: true } : {}
  if (config.provider === "mollie") {
    return { ...source, provider: config.provider, enabled: config.enabled, mode: config.mode,
      hasTest: !!config.testKey, hasLive: !!config.liveKey }
  }
  const { provider, enabled, host, port, secure, user, fromName, fromAddress } = config
  return { ...source, provider, enabled, host, port, secure, user, fromName, fromAddress }
}

export type PublicConnection = ReturnType<typeof publicConnection>

export async function saveConnection(input: Connection) {
  const config = connectionSchema.parse(input)
  if (config.provider === "mollie") {
    const old = await readConnection("mollie")
    if (!old?.fromEnv || config.mode === "test") config.testKey ||= old?.testKey ?? ""
    if (!old?.fromEnv || config.mode === "live") config.liveKey ||= old?.liveKey ?? ""
    if (!(config.mode === "test" ? config.testKey : config.liveKey)) return null
  } else if (!config.pass) {
    const old = await readConnection("smtp")
    if (!old || old.host !== config.host || old.port !== config.port || old.user !== config.user || old.secure !== config.secure) return null
    config.pass = old.pass
  }
  await query(
    `INSERT INTO integration_settings (provider, enabled, config) VALUES ($1, $2, $3::jsonb)
     ON CONFLICT (provider) WHERE provider <> 'custom_footer_script'
     DO UPDATE SET enabled = EXCLUDED.enabled, config = EXCLUDED.config, updated_at = NOW()`,
    [config.provider, config.enabled, JSON.stringify({ secret: await encryptSecret(JSON.stringify(config)) })]
  )
  return publicConnection(config)
}

export async function removeConnection(provider: Provider) {
  await query("DELETE FROM integration_settings WHERE provider = $1", [provider])
}
