import { readFileSync } from "node:fs"
import { createInterface } from "node:readline/promises"
import { parseEnv } from "node:util"
import QRCode from "qrcode"
import { z } from "zod"
import { firstAdmin } from "./first-admin.mjs"
import { connect } from "./platform-local.mjs"
import { neonTarget, SetupError, targetName } from "./platform-provision.mjs"

let db, terminal
try {
  const [mode, address, ...extra] = process.argv.slice(2)
  const email = address?.trim().toLowerCase()
  if (mode !== "--neon" || extra.length || !z.email().safeParse(email).success)
    throw new SetupError("Gebruik npm run admin:create -- --neon naam@voorbeeld.nl")
  if (!process.stdin.isTTY || !process.stdout.isTTY)
    throw new SetupError("Gebruik een privéterminal zonder uitvoeromleiding.")
  const env = process.env.PLATFORM_DIRECT_URL ? process.env : parseEnv(readFileSync(".env.neon.local", "utf8"))
  const url = neonTarget(env.PLATFORM_DIRECT_URL)
  const target = targetName(url)
  terminal = createInterface({ input: process.stdin, output: process.stdout })
  console.log("Eerste superadmin", email, "\nNeon-platform:", target)
  const answer = await terminal.question("Typ de volledige host/databasenaam ter bevestiging: ")
  if (answer.trim() !== target) throw new SetupError("Afgebroken. Doel niet bevestigd.")
  db = await connect(url.href)
  await firstAdmin(db, url, env.PLATFORM_JWT_SECRET, email, async (uri, password) => {
    const qr = await QRCode.toString(uri, { type: "terminal", small: true })
    console.log("Bewaar het eenmalig getoonde wachtwoord in je wachtwoordmanager en scan de QR-code.")
    console.log("Wachtwoord:", password, "\n" + qr)
    return (await terminal.question("Zescijferige 2FA-code: ")).trim()
  })
  console.log("Superadmin aangemaakt. Wacht voor het inloggen op de volgende authenticatorcode.")
} catch (error) {
  console.error(error instanceof SetupError ? error.message :
    "Aanmaak niet bevestigd. Controleer .env.neon.local, de verbinding en de platformsetup.")
  process.exitCode = 1
} finally {
  terminal?.close()
  await db?.end()
}
