import { NextResponse } from "next/server"
import { z } from "zod"
import { requireRole } from "@/lib/auth-guard"
import { EMPLOYEE_SCOPES, type EmployeeScope } from "@/lib/permissions"
import { createEmployee, deleteEmployee, getAdminEmployees, updateEmployee } from "@/lib/services/users.service"
import { setResetToken } from "@/lib/services/users.service"
import { addOutboxEmail } from "@/lib/services/email-outbox.service"
import { buildPasswordResetEmail } from "@/lib/services/email-templates.service"
import { futureDate, generateToken } from "@/lib/tokens"
import { getPublicAppUrl } from "@/lib/public-url"

const scope = z.enum(EMPLOYEE_SCOPES)
const employeeSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1).max(100),
  email: z.string().email(),
  password: z.string().min(8).max(200).optional(),
  scopes: z.array(scope),
  role: z.enum(["employee", "admin"]),
})

function errorResponse(error: unknown) {
  if (error instanceof z.ZodError) return NextResponse.json({ error: "Invalid request", details: error.flatten() }, { status: 400 })
  if (typeof error === "object" && error && "code" in error && (error as { code?: string }).code === "23505") {
    return NextResponse.json({ error: "Email is already in use" }, { status: 409 })
  }
  if (error instanceof Error && (error.message.startsWith("You cannot") || error.message.startsWith("The final"))) {
    return NextResponse.json({ error: error.message }, { status: 400 })
  }
  return NextResponse.json({ error: "Employee operation failed" }, { status: 500 })
}

export async function GET() {
  const { error } = await requireRole("admin"); if (error) return error
  return NextResponse.json({ employees: await getAdminEmployees() })
}

export async function POST(request: Request) {
  const { error } = await requireRole("admin"); if (error) return error
  try {
    const body = employeeSchema.omit({ password: true }).parse(await request.json())
    const employee = await createEmployee({ ...body, scopes: body.scopes as EmployeeScope[] })
    const token = generateToken()
    await setResetToken(employee.id, token, futureDate(24 * 60))
    const resetUrl = `${await getPublicAppUrl()}/reset-password?token=${token}`
    const email = await buildPasswordResetEmail({ name: body.name, resetUrl })
    await addOutboxEmail({
      toEmail: body.email.toLowerCase().trim(), subject: email.subject, body: email.text,
      html: email.html, attachments: email.attachments,
    })
    return NextResponse.json({ employee }, { status: 201 })
  } catch (error) { return errorResponse(error) }
}

export async function PATCH(request: Request) {
  const { user, error } = await requireRole("admin"); if (error || !user) return error
  try {
    const body = employeeSchema.extend({ id: z.string().uuid() }).parse(await request.json())
    const employee = await updateEmployee({ ...body, scopes: body.scopes as EmployeeScope[], actorId: user.id })
    return employee ? NextResponse.json({ employee }) : NextResponse.json({ error: "Employee not found" }, { status: 404 })
  } catch (error) { return errorResponse(error) }
}

export async function DELETE(request: Request) {
  const { user, error } = await requireRole("admin"); if (error || !user) return error
  try {
    const { id } = z.object({ id: z.string().uuid() }).parse(await request.json())
    return await deleteEmployee(id, user.id) ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "User not found" }, { status: 404 })
  } catch (error) { return errorResponse(error) }
}
