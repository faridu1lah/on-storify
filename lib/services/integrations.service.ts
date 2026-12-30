import "server-only"

import { unstable_cache } from "next/cache"
import { query } from "@/lib/db"

export const GOOGLE_ANALYTICS_PROVIDER = "google_analytics"
export const CUSTOM_FOOTER_SCRIPT_PROVIDER = "custom_footer_script"

type IntegrationRow = {
  enabled: boolean
  config: { measurementId?: string } | null
}

type FooterScriptRow = {
  id: string
  enabled: boolean
  config: { name?: string; script?: string } | null
}

export type GoogleAnalyticsSettings = {
  installed: boolean
  enabled: boolean
  measurementId: string
}

export type FooterScriptSettings = {
  id: string
  installed: boolean
  enabled: boolean
  name: string
  script: string
}

export function normalizeGoogleMeasurementId(value: string) {
  return value.trim().toUpperCase()
}

export function isGoogleMeasurementId(value: string) {
  return /^G-[A-Z0-9]{4,20}$/.test(normalizeGoogleMeasurementId(value))
}

async function getGoogleAnalyticsSettingsUncached(): Promise<GoogleAnalyticsSettings> {
  const result = await query<IntegrationRow>(
    `SELECT enabled, config
     FROM integration_settings
     WHERE provider = $1
     LIMIT 1`,
    [GOOGLE_ANALYTICS_PROVIDER]
  )
  const row = result.rows[0]

  return {
    installed: Boolean(row),
    enabled: row?.enabled === true,
    measurementId: typeof row?.config?.measurementId === "string" ? row.config.measurementId : "",
  }
}

const getGoogleAnalyticsSettingsCached = unstable_cache(
  getGoogleAnalyticsSettingsUncached,
  ["google-analytics-settings"],
  { revalidate: 3600, tags: ["integration-settings"] }
)

export function getGoogleAnalyticsSettings(options?: { fresh?: boolean }) {
  return options?.fresh ? getGoogleAnalyticsSettingsUncached() : getGoogleAnalyticsSettingsCached()
}

export async function saveGoogleAnalyticsSettings(input: GoogleAnalyticsSettings) {
  const measurementId = normalizeGoogleMeasurementId(input.measurementId)

  await query(
    `INSERT INTO integration_settings (provider, enabled, config)
     VALUES ($1, $2, $3::jsonb)
     ON CONFLICT (provider) WHERE provider <> 'custom_footer_script' DO UPDATE
     SET enabled = EXCLUDED.enabled,
         config = EXCLUDED.config,
         updated_at = NOW()`,
    [GOOGLE_ANALYTICS_PROVIDER, input.enabled, JSON.stringify({ measurementId })]
  )
}

export async function deleteGoogleAnalyticsSettings() {
  await query(`DELETE FROM integration_settings WHERE provider = $1`, [GOOGLE_ANALYTICS_PROVIDER])
}

async function getFooterScriptSettingsUncached(): Promise<FooterScriptSettings[]> {
  const result = await query<FooterScriptRow>(
    `SELECT id, enabled, config FROM integration_settings WHERE provider = $1 ORDER BY created_at ASC`,
    [CUSTOM_FOOTER_SCRIPT_PROVIDER]
  )
  return result.rows.map((row) => ({
    id: row.id,
    installed: true,
    enabled: row.enabled === true,
    name: typeof row.config?.name === "string" ? row.config.name : "",
    script: typeof row.config?.script === "string" ? row.config.script : "",
  }))
}

const getFooterScriptSettingsCached = unstable_cache(
  getFooterScriptSettingsUncached,
  ["custom-footer-script-settings"],
  { revalidate: 3600, tags: ["integration-settings"] }
)

export function getFooterScriptSettings(options?: { fresh?: boolean }) {
  return options?.fresh ? getFooterScriptSettingsUncached() : getFooterScriptSettingsCached()
}

export async function saveFooterScriptSettings(input: FooterScriptSettings) {
  const config = JSON.stringify({ name: input.name.trim(), script: input.script.trim() })
  if (input.id) {
    const result = await query(
      `UPDATE integration_settings SET enabled = $2, config = $3::jsonb, updated_at = NOW() WHERE id = $1 AND provider = $4`,
      [input.id, input.enabled, config, CUSTOM_FOOTER_SCRIPT_PROVIDER]
    )
    if (result.rowCount) return input.id
  }
  const result = await query<{ id: string }>(
    `INSERT INTO integration_settings (provider, enabled, config) VALUES ($1, $2, $3::jsonb) RETURNING id`,
    [CUSTOM_FOOTER_SCRIPT_PROVIDER, input.enabled, config]
  )
  return result.rows[0].id
}

export async function deleteFooterScriptSettings(id: string) {
  await query(`DELETE FROM integration_settings WHERE id = $1 AND provider = $2`, [id, CUSTOM_FOOTER_SCRIPT_PROVIDER])
}
