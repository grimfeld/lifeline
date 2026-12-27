"use client"

import { useTheme } from "next-themes"
import { Toaster as Sonner, type ToasterProps } from "sonner"
import { AnotherDayHost } from "../../lib/anotherDay"
import { toasterRef } from "../../lib/toasterBranch"
import { CircleCheckIcon, InfoIcon, TriangleAlertIcon, OctagonXIcon, Loader2Icon } from "lucide-react"

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme()

  return (
    <>
      <Sonner
        // A focus branch of every kit Dialog and Sheet: a toast over one is reachable by keyboard.
        ref={toasterRef}
        theme={theme as ToasterProps["theme"]}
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
            // A modal Dialog or Sheet (the Peek) turns pointer events off on <body>, and the toasts inherit it:
            // a toast's action (Undo, Another day) stays pressable over one. Kit Dialogs and Sheets ignore the press (`keepToastsInside`).
            pointerEvents: "auto",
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
