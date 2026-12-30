import { redirect } from "next/navigation"
import { LockKeyhole } from "lucide-react"
import { session } from "@/lib/auth"
import { Brand } from "@/lib/ui"

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (await session()) redirect("/")
  const { error } = await searchParams
  return (
    <main className="login">
      <div>
        <Brand />
        <section className="panel pad">
          <span className="eyebrow">
            <LockKeyhole size={15} /> Platformbeheer
          </span>
          <h1>Inloggen</h1>
          {error && (
            <p role="alert">
              {error === "limited"
                ? "Te veel pogingen. Probeer het over tien minuten opnieuw."
                : "Controleer je gegevens en gebruik een nieuwe authenticatorcode."}
            </p>
          )}
          <form method="post" action="/manage" className="stack">
            <input type="hidden" name="action" value="login" />
            <label>
              E-mailadres
              <input type="email" name="email" required autoComplete="username" />
            </label>
            <label>
              Wachtwoord
              <input type="password" name="password" required autoComplete="current-password" />
            </label>
            <label>
              Authenticatorcode
              <input
                name="code"
                inputMode="numeric"
                pattern="[0-9]{6}"
                maxLength={6}
                required
                autoComplete="one-time-code"
                placeholder="000000"
              />
            </label>
            <button>Inloggen</button>
          </form>
        </section>
      </div>
    </main>
  )
}
