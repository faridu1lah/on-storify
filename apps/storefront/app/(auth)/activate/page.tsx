"use client"
import { useState } from "react"

export default function Activate() {
  const [message, setMessage] = useState("")
  const [busy, setBusy] = useState(false)
  return (
    <main className="mx-auto max-w-lg px-6 py-20">
      <h1 className="text-3xl font-semibold">Activeer je webshop</h1>
      <p className="my-4">Kies een wachtwoord van minimaal 12 tekens voor je eigenaarsaccount.</p>
      <form
        method="post"
        className="grid gap-4"
        onSubmit={async (e) => {
          e.preventDefault()
          const data = new FormData(e.currentTarget)
          const password = String(data.get("password"))
          if (password !== data.get("confirm")) return setMessage("De wachtwoorden verschillen.")
          if (new TextEncoder().encode(password).length > 72) return setMessage("Gebruik maximaal 72 bytes.")
          setBusy(true)
          const response = await fetch("/api/auth/activate", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ token: location.hash.slice(1), password }),
          }).catch(() => null)
          if (response?.ok) return location.replace("/admin/setup")
          setBusy(false)
          setMessage(
            response?.status === 429
              ? "Te veel pogingen. Probeer het later opnieuw."
              : "Controleer of je de nieuwste uitnodiging gebruikt. Vraag zo nodig een nieuwe link aan.",
          )
        }}
      >
        <label>
          Wachtwoord
          <input
            name="password"
            autoComplete="new-password"
            type="password"
            minLength={12}
            required
            className="w-full border rounded p-3"
          />
        </label>
        <label>
          Herhaal wachtwoord
          <input
            name="confirm"
            autoComplete="new-password"
            type="password"
            minLength={12}
            required
            className="w-full border rounded p-3"
          />
        </label>
        {message && <p role="alert">{message}</p>}
        <button disabled={busy} className="rounded bg-black p-3 text-white">
          {busy ? "Bezig…" : "Account activeren"}
        </button>
      </form>
    </main>
  )
}
