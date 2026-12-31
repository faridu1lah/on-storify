import { readFileSync } from "node:fs"
import { homedir } from "node:os"
import { parseEnv } from "node:util"
import { SetupError, neonTarget, provision, targetName } from "./platform-provision.mjs"

export async function setupNeon(args) {
  try {
    const env = process.env.PLATFORM_DIRECT_URL
      ? process.env
      : parseEnv(readFileSync(".env.neon.local", "utf8"))
    const url = neonTarget(env.PLATFORM_DIRECT_URL)
    const target = targetName(url)
    if (args.length && (args.length !== 2 || args[0] !== "--apply" || args[1] !== target))
      throw Error("Doel niet bevestigd.")
    const dir = homedir() + "/.on-storify-neon/" + target
    const { existing } = await provision({
      url,
      dir,
      apply: args.length === 2,
      credentials: { platform_app: env.PLATFORM_APP_PASSWORD, platform_reader: env.PLATFORM_READER_PASSWORD },
    })
    if (!args.length) {
      console.log("Doel gecontroleerd zonder wijzigingen:", target)
      console.log("Bestaande rollen:", existing.join(", ") || "geen")
      console.log("Alleen voor een afzonderlijke platformdatabase. Bevestig het doel met:")
      console.log("npm run db:setup -- --neon --apply " + target)
    } else
      console.log(
        "Platformmigraties, rollen, rechten en verbindingen gecontroleerd. Vercel-waarden:",
        dir + "/vercel.env",
      )
  } catch (error) {
    console.error(
      error instanceof SetupError
        ? error.message
        : "Setup mislukt. Controleer .env.neon.local, de directe Neon-URL, rechten, wachtwoorden en Prisma-historie.",
    )
    process.exitCode = 1
  }
}
