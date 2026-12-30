import "server-only"

import { query } from "@/lib/db"
import { sendTransactionalEmail } from "@/lib/services/email.service"

export async function addOutboxEmail(payload: {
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
}) {
  await query(
    `INSERT INTO email_outbox (to_email, subject, body)
     VALUES ($1, $2, $3)`,
    [payload.toEmail, payload.subject, payload.body]
  )

  try {
    return (await sendTransactionalEmail(payload)).sent
  } catch {
    console.error("Failed to send email")
    return false
  }
}
