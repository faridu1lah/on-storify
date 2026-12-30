import { revalidatePath, revalidateTag } from "next/cache"
import { NextResponse } from "next/server"
import { z } from "zod"
import { requireScope } from "@/lib/auth-guard"
import { deleteFooterScriptSettings, getFooterScriptSettings, saveFooterScriptSettings } from "@/lib/services/integrations.service"

const schema = z.object({
  id: z.union([z.string().uuid(), z.literal("")]).optional().default(""),
  enabled: z.boolean(),
  name: z.string().trim().min(1, "Enter a name for this script.").max(100),
  script: z.string().trim().min(1, "Paste a footer script.").max(100_000),
})

function refresh() {
  revalidateTag("integration-settings", "max")
  revalidatePath("/", "layout")
}

export async function GET() {
  const { error } = await requireScope("addons.read")
  if (error) return error
  return NextResponse.json({ settings: await getFooterScriptSettings({ fresh: true }) })
}

export async function PATCH(request: Request) {
  const { error } = await requireScope("addons.write")
  if (error) return error
  try {
    const payload = schema.parse(await request.json())
    const id = await saveFooterScriptSettings({ ...payload, installed: true })
    const settings = { ...payload, id, installed: true }
    refresh()
    return NextResponse.json({ ok: true, settings })
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: error.issues[0]?.message || "Invalid script." }, { status: 400 })
    return NextResponse.json({ error: "Unable to save footer script." }, { status: 500 })
  }
}

export async function DELETE(request: Request) {
  const { error } = await requireScope("addons.write")
  if (error) return error
  try {
    const id = new URL(request.url).searchParams.get("id")
    if (!id || !z.string().uuid().safeParse(id).success) return NextResponse.json({ error: "Invalid script ID." }, { status: 400 })
    await deleteFooterScriptSettings(id)
    refresh()
    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json({ error: "Unable to delete footer script." }, { status: 500 })
  }
}
