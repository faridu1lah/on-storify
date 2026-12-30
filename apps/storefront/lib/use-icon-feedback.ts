"use client"

import { useEffect, useRef, useState } from "react"

type FeedbackState = "idle" | "loading" | "success"

export function useIconFeedback() {
  const [state, setState] = useState<FeedbackState>("idle")
  const loadingTimerRef = useRef<number | null>(null)
  const successTimerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (loadingTimerRef.current) window.clearTimeout(loadingTimerRef.current)
      if (successTimerRef.current) window.clearTimeout(successTimerRef.current)
    }
  }, [])

  function trigger() {
    if (loadingTimerRef.current) window.clearTimeout(loadingTimerRef.current)
    if (successTimerRef.current) window.clearTimeout(successTimerRef.current)

    setState("loading")
    loadingTimerRef.current = window.setTimeout(() => {
      setState("success")
      successTimerRef.current = window.setTimeout(() => {
        setState("idle")
      }, 900)
    }, 320)
  }

  return { state, trigger }
}
