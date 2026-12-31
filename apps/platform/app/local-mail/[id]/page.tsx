import { readFile } from "node:fs/promises"
import path from "node:path"
import { createHash } from "node:crypto"
import { notFound, redirect } from "next/navigation"
import { z } from "zod"
import { session } from "@/lib/auth"
import { db } from "@/lib/db"
import { localMailbox } from "@/lib/invitations"

export default async function Mail({ params }: { params: Promise<{ id: string }> }) {
  if (!(await session())) redirect("/login")
  const { id } = await params
  if (!localMailbox() || !z.uuid().safeParse(id).success) notFound()
  const invitation = await db().tenant_invitations.findFirst({
    where: {
      id,
      revoked_at: null,
      used_at: null,
      expires_at: { gt: new Date() },
      tenants: { status: "setup" },
    },
    include: { tenants: { select: { name: true, slug: true } } },
  })
  if (!invitation) notFound()
  const message = await readFile(
    path.join(process.env.LOCAL_MAIL_DIR || path.join(process.cwd(), ".local-mail"), id + ".eml"),
    "utf8",
  ).catch(() => "")
  const token = message.match(/\/activate#([\w-]{43})\s/)?.[1]
  if (!token || createHash("sha256").update(token).digest("hex") !== invitation.token_hash) notFound()
  const link =
    "http://" +
    invitation.tenants.slug +
    ".localhost:" +
    (process.env.LOCAL_STOREFRONT_PORT || "3000") +
    "/activate#" +
    token
  return (
    <main className="login">
      <div className="panel pad stack">
        <small>Lokale testmail · {invitation.email}</small>
        <h1>Activeer je webshop {invitation.tenants.name}</h1>
        <p>Stel binnen 24 uur je wachtwoord in. Deze link werkt één keer.</p>
        <a className="button" rel="noreferrer" href={link}>
          Webshop activeren
        </a>
      </div>
    </main>
  )
}
