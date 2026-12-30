"use client"

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react"

type SessionUser = {
  id: string
  name: string
  role: "customer" | "employee" | "admin"
  scopes: string[]
}

type SessionContextValue = {
  user: SessionUser | null
  isAuthenticated: boolean
  isLoaded: boolean
  refreshSession: () => Promise<void>
}

const SessionContext = createContext<SessionContextValue | undefined>(undefined)

export function SessionProvider({ children, initialUser = null }: { children: ReactNode; initialUser?: SessionUser | null }) {
  const [user, setUser] = useState<SessionUser | null>(initialUser)
  const [isLoaded, setIsLoaded] = useState(true)

  const refreshSession = useCallback(async () => {
    const response = await fetch("/api/auth/me", { cache: "no-store" }).catch(() => null)
    if (!response?.ok) {
      setUser(null)
      setIsLoaded(true)
      return
    }

    const data = (await response.json().catch(() => null)) as { user?: SessionUser | null } | null
    setUser(data?.user ?? null)
    setIsLoaded(true)
  }, [])

  useEffect(() => {
    function handleAuthChanged() {
      void refreshSession()
    }

    window.addEventListener("auth-changed", handleAuthChanged)
    return () => window.removeEventListener("auth-changed", handleAuthChanged)
  }, [refreshSession])

  const value = useMemo(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isLoaded,
      refreshSession,
    }),
    [user, isLoaded, refreshSession]
  )

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}

export function useSession() {
  const context = useContext(SessionContext)
  if (!context) throw new Error("useSession must be used within SessionProvider")
  return context
}
