import { onboarding } from "@/lib/onboarding"
import { draftSchema } from "@/lib/setup-draft"
export async function POST(request: Request) {
  try {
    const draft = draftSchema.parse(await request.json())
    return Response.json(await onboarding("save", { draft }))
  } catch {
    return new Response(null, { status: 400 })
  }
}
