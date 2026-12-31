import { randomBytes } from "node:crypto"
import bcrypt from "bcryptjs"
import { connect, localConfig } from "./platform-local.mjs"
if (!process.stdout.isTTY) throw Error("Gebruik een privéterminal")
const { url } = localConfig()
const platform = await connect(url("platform_dev"))
const email = "testshop@example.test"
try {
  const match = await platform.query(
    "SELECT FROM tenants t JOIN tenant_databases d ON d.tenant_id=t.id WHERE t.slug='testshop' AND t.owner_email=$1 AND d.database_name='tenant_b_dev' AND d.provider='docker' AND d.status='active'",
    [email],
  )
  if (match.rowCount !== 1) throw Error("Lokale Testshop demo niet gevonden of eigenaar gewijzigd")
} finally {
  await platform.end()
}
const db = await connect(url("tenant_b_dev"))
try {
  const password = randomBytes(20).toString("base64url")
  const result = await db.query(
    "INSERT INTO users(name,email,password_hash,role,email_verified) VALUES('Demo eigenaar',$1,$2,'admin',true) ON CONFLICT DO NOTHING",
    [email, await bcrypt.hash(password, 12)],
  )
  if (!result.rowCount) throw Error("Account bestaat al. Bestaande gegevens blijven behouden.")
  console.log("http://testshop.localhost:3000/login", email, "Eenmalig getoond wachtwoord", password)
} finally {
  await db.end()
}
