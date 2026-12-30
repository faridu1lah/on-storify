'use client'

import { useTheme } from 'next-themes'
import { Toaster as Sonner, ToasterProps } from 'sonner'

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = 'system' } = useTheme()

  return (
    <Sonner
      theme={theme as ToasterProps['theme']}
      className="toaster group"
      toastOptions={{
        classNames: {
          toast:
            'rounded-2xl border border-border bg-card/95 text-card-foreground shadow-[0_18px_48px_rgba(119,27,52,0.16)] backdrop-blur-md',
          title: 'font-medium text-foreground',
          description: 'text-muted-foreground',
          actionButton:
            'bg-primary text-primary-foreground hover:bg-primary/90',
          cancelButton:
            'bg-secondary text-secondary-foreground hover:bg-secondary/90',
        },
      }}
      style={
        {
          '--normal-bg': 'var(--card)',
          '--normal-text': 'var(--card-foreground)',
          '--normal-border': 'var(--border)',
          '--success-bg': 'color-mix(in srgb, var(--card) 86%, var(--accent) 14%)',
          '--success-text': 'var(--foreground)',
          '--success-border': 'color-mix(in srgb, var(--primary) 26%, var(--border) 74%)',
          '--error-bg': 'color-mix(in srgb, var(--card) 88%, #f8d7d7 12%)',
          '--error-text': 'var(--foreground)',
          '--error-border': 'color-mix(in srgb, var(--destructive) 35%, var(--border) 65%)',
        } as React.CSSProperties
      }
      {...props}
    />
  )
}

export { Toaster }
