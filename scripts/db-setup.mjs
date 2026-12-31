import { setupLocal } from "./local-db.mjs"

const [action, ...args] = process.argv.slice(2)
if (action === "platform" && args[0] === "--neon") {
  const { setupNeon } = await import("./setup-platform-neon.mjs")
  await setupNeon(args.slice(1))
} else if (!args.length || (action === "reset" && args.length === 1)) {
  await setupLocal(action, args[0])
} else {
  throw Error("Onbekende opties. Gebruik db:setup lokaal of db:setup -- --neon voor doelcontrole")
}
