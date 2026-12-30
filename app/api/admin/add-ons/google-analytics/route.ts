import { revalidatePath, revalidateTag } from "next/cache"
import { NextResponse } from "next/server"
import { z } from "zod"
import { requireScope } from "@/lib/auth-guard"
import {
  getGoogleAnalyticsSettings,
  isGoogleMeasurementId,
  normalizeGoogleMeasurementId,
  deleteGoogleAnalyticsSettings,
  saveGoogleAnalyticsSettings,
} from "@/lib/services/integrations.service"

const schema = z
  .object({
    enabled: z.boolean(),
    measurementId: z.string().max(32).transform(normalizeGoogleMeasurementId),
  })
  .superRefine((value, context) => {
    if (value.measurementId && !isGoogleMeasurementId(value.measurementId)) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ["measurementId"], message: "Enter a valid Google Measurement ID (G-XXXXXXXXXX)." })
    }
    if (value.enabled && !value.measurementId) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ["measurementId"], message: "A Measurement ID is required when Google Analytics is enabled." })
    }
  })

export async function GET() {
  const { error } = await requireScope("addons.read")
  if (error) return error
  return NextResponse.json({ settings: await getGoogleAnalyticsSettings({ fresh: true }) })
}

export async function PATCH(request: Request) {
  const { error } = await requireScope("addons.write")
  if (error) return error

  try {
    const payload = schema.parse(await request.json())
    const settings = { ...payload, installed: true }
    await saveGoogleAnalyticsSettings(settings)
    revalidateTag("integration-settings", "max")
    revalidatePath("/", "layout")
    return NextResponse.json({ ok: true, settings })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues[0]?.message || "Invalid settings." }, { status: 400 })
    }
    return NextResponse.json({ error: "Unable to save Google Analytics settings." }, { status: 500 })
  }
}

export async function DELETE() {
  const { error } = await requireScope("addons.write")
  if (error) return error

  try {
    await deleteGoogleAnalyticsSettings()
    revalidateTag("integration-settings", "max")
    revalidatePath("/", "layout")
    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json({ error: "Unable to delete Google Analytics." }, { status: 500 })
  }
}
