import "server-only"

import { query } from "@/lib/db"
import { sendTransactionalEmail } from "@/lib/services/email.service"

type Message = Parameters<typeof sendTransactionalEmail>[0]
type Extras = Pick<Message, "html" | "replyTo"> & {
  attachments?: (Omit<NonNullable<Message["attachments"]>[number], "content"> & { content: string })[]
}

// Order confirmations have their own lease on orders, so only one queue owns each retry.
export async function addOutboxEmail(payload: Message, retry = true) {
  const { toEmail, subject, body, html, replyTo, attachments } = payload
  const extras: Extras = {
    html,
    replyTo,
    attachments: attachments?.map((a) => ({ ...a, content: a.content.toString("base64") })),
  }
  const { rows } = await query<{ id: string }>(
    `INSERT INTO email_outbox(to_email,subject,body,delivery_payload,next_attempt_at)
    VALUES ($1,$2,$3,$4,CASE WHEN $5 THEN NOW() END) RETURNING id`,
    [toEmail, subject, body, retry ? JSON.stringify(extras) : null, retry],
  )
  return dispatch(rows[0].id, retry ? undefined : payload)
}

async function dispatch(id: string, single?: Message) {
  const { rows } = await query<{
    to_email: string
    subject: string
    body: string
    delivery_payload: Extras
    attempts: number
  }>(
    `UPDATE email_outbox SET attempts=attempts+1,
      next_attempt_at=CASE WHEN delivery_payload IS NOT NULL THEN NOW()+interval '5 minutes' END
      WHERE id=$1 AND sent_at IS NULL AND attempts<5 AND
      (next_attempt_at<=NOW() OR ($2 AND attempts=0))
      RETURNING to_email,subject,body,delivery_payload,attempts`,
    [id, Boolean(single)],
  )
  const row = rows[0]
  if (!row) return false
  const extra = row.delivery_payload
  const message = single ?? {
    toEmail: row.to_email,
    subject: row.subject,
    body: row.body,
    ...extra,
    attachments: extra.attachments?.map((a) => ({ ...a, content: Buffer.from(a.content, "base64") })),
  }
  let sent = false
  try {
    sent = (await sendTransactionalEmail(message)).sent
  } catch {
    console.error("Shop email delivery failed")
  }
  await query(
    `UPDATE email_outbox SET sent_at=CASE WHEN $2 THEN NOW() END,
    delivery_payload=CASE WHEN $2 OR attempts>=5 THEN NULL ELSE delivery_payload END,
    next_attempt_at=CASE WHEN NOT $2 AND attempts<5 AND delivery_payload IS NOT NULL
      THEN NOW()+power(2,attempts)*interval '1 minute' END
    WHERE id=$1 AND attempts=$3`,
    [id, sent, row.attempts],
  )
  return sent
}

export async function retryOutbox() {
  const { rows } = await query<{ id: string }>(
    `SELECT id FROM email_outbox WHERE next_attempt_at<=NOW() AND attempts<5 ORDER BY next_attempt_at LIMIT 10`,
  )
  for (const row of rows) await dispatch(row.id)
}
