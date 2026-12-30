import { NextResponse } from "next/server"
import { requireScope } from "@/lib/auth-guard"
import { createInvitedCustomer, deleteCustomer, getAdminCustomers, getUserById, setResetToken } from "@/lib/services/users.service"
import { z } from "zod"
import { addOutboxEmail } from "@/lib/services/email-outbox.service"
import { buildPasswordResetEmail } from "@/lib/services/email-templates.service"
import { futureDate, generateToken } from "@/lib/tokens"
import { getPublicAppUrl } from "@/lib/public-url"

export async function GET() {
  const { error } = await requireScope("customers.read")
  if (error) return error

  const customers = await getAdminCustomers()
  return NextResponse.json({ customers })
}

export async function POST(request: Request) {
  const { error } = await requireScope("customers.write")
  if (error) return error
  try {
    const { id } = z.object({ id: z.string().uuid() }).parse(await request.json())
    const user = await getUserById(id)
    if (!user || user.role !== "customer") return NextResponse.json({ error: "Customer not found" }, { status: 404 })
    const token = generateToken()
    await setResetToken(user.id, token, futureDate(30))
    const email = await buildPasswordResetEmail({ name: user.name, resetUrl: `${await getPublicAppUrl()}/reset-password?token=${token}` })
    await addOutboxEmail({ toEmail: user.email, subject: email.subject, body: email.text, html: email.html, attachments: email.attachments })
    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json({ error: "Unable to send password reset link" }, { status: 400 })
  }
}

export async function DELETE(request: Request) {
  const { error } = await requireScope("customers.write")
  if (error) return error
  try {
    const { id } = z.object({ id: z.string().uuid() }).parse(await request.json())
    return await deleteCustomer(id) ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Customers with orders cannot be deleted" }, { status: 409 })
  } catch {
    return NextResponse.json({ error: "Unable to delete customer" }, { status: 400 })
  }
}

export async function PUT(request: Request) {
  const { error } = await requireScope("customers.write")
  if (error) return error
  try {
    const body = z.object({ name: z.string().trim().min(1).max(100), email: z.string().email() }).parse(await request.json())
    const customer = await createInvitedCustomer(body)
    const token = generateToken()
    await setResetToken(customer.id, token, futureDate(24 * 60))
    const email = await buildPasswordResetEmail({ name: customer.name, resetUrl: `${await getPublicAppUrl()}/reset-password?token=${token}` })
    await addOutboxEmail({ toEmail: customer.email, subject: email.subject, body: email.text, html: email.html, attachments: email.attachments })
    return NextResponse.json({ customer }, { status: 201 })
  } catch (error) {
    if (typeof error === "object" && error && "code" in error && (error as { code?: string }).code === "23505") return NextResponse.json({ error: "Email is already in use" }, { status: 409 })
    return NextResponse.json({ error: "Unable to create customer" }, { status: 400 })
  }
}
