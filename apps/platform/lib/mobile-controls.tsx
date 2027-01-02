"use client"

import { Menu, UserRound, X } from "lucide-react"
import { useRef, type ReactNode } from "react"

const icons = { Menu, Account: UserRound }

export function MobileControl({ label, children }: { label: keyof typeof icons; children: ReactNode }) {
  const panel = useRef<HTMLDivElement>(null)
  const Icon = icons[label]
  const id = "mobile-" + label
  const layout = label === "Menu"
    ? "inset-0 h-dvh w-full md:inset-auto md:top-20 md:right-6 md:h-auto md:max-h-[calc(100dvh-6rem)] md:w-80 md:rounded-3xl"
    : "inset-auto top-20 right-3 max-h-[calc(100dvh-6rem)] w-80 max-w-[calc(100vw-1.5rem)] rounded-3xl sm:right-6"
  return (
    <>
      <button type="button" aria-label={label} popoverTarget={id}
        className="size-11 shrink-0 rounded-full bg-white p-0 text-zinc-800 shadow-xs hover:bg-zinc-200">
        <Icon size={20} />
      </button>
      <div id={id} ref={panel} popover="auto" aria-label={label}
        className={`fixed overflow-y-auto overscroll-contain bg-white p-4 text-zinc-900 shadow-xl xl:hidden ${layout}`}
        onClick={(event) => {
          if (event.target instanceof Element && event.target.closest("a")) panel.current?.hidePopover()
        }}
        onSubmit={() => panel.current?.hidePopover()}>
        <div className="mb-2 flex items-center justify-between">
          <h2>{label}</h2>
          <button type="button" aria-label="Sluiten" popoverTarget={id} popoverTargetAction="hide"
            className="size-10 bg-zinc-100 p-0 text-zinc-800 hover:bg-zinc-200">
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </>
  )
}
