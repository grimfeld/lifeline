"use client"

import { Toaster as Sonner, type ToasterProps } from "sonner"
import { AnotherDayHost } from "../../lib/anotherDay"
import { usePageScheme } from "../../lib/pageScheme"
import { CircleCheckIcon, InfoIcon, TriangleAlertIcon, OctagonXIcon, Loader2Icon } from "lucide-react"

const Toaster = ({ ...props }: ToasterProps) => {
  // Lifeline's light or dark, not the device's: toasts belong to the whole app (ADR 0143).
  const scheme = usePageScheme()

  return (
    <>
      <Sonner
        theme={scheme}
        className="toaster group"
        icons={{
          success: (
            <CircleCheckIcon className="size-4" />
          ),
          info: (
            <InfoIcon className="size-4" />
          ),
          warning: (
            <TriangleAlertIcon className="size-4" />
          ),
          error: (
            <OctagonXIcon className="size-4" />
          ),
          loading: (
            <Loader2Icon className="size-4 animate-spin" />
          ),
        }}
        style={
          {
            "--normal-bg": "var(--popover)",
            "--normal-text": "var(--popover-foreground)",
            "--normal-border": "var(--border)",
            "--border-radius": "var(--radius)",
          } as React.CSSProperties
        }
        toastOptions={{
          classNames: {
            toast: "cn-toast",
          },
        }}
        {...props}
      />
      {/* The dialog a toast's Another day opens (`toastWithAnotherDay`): it outlives the toast. */}
      <AnotherDayHost />
    </>
  )
}

export { Toaster }
