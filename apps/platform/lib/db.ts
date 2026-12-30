import "server-only"
import { PrismaPg } from "@prisma/adapter-pg"
import { PrismaClient, type Prisma } from "../../../database/platform/generated/client"

const globalDb = globalThis as typeof globalThis & { adminDb?: PrismaClient }
export function db() {
  const connectionString = process.env.PLATFORM_DATABASE_URL
  if (!connectionString) throw Error("Platform database missing")
  return (globalDb.adminDb ??= new PrismaClient({
    adapter: new PrismaPg({
      connectionString,
      max: 4,
      connectionTimeoutMillis: 3000,
      idleTimeoutMillis: 15000,
    }),
    errorFormat: "minimal",
  }))
}
export type Tx = Prisma.TransactionClient
export function audit(
  tx: Tx,
  actor: string | null,
  action: string,
  target: string,
  tenant?: string,
  result = "Geslaagd",
) {
  return tx.audit_logs.create({ data: { actor_id: actor, action, target, tenant_id: tenant, result } })
}
