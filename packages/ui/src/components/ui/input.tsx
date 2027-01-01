import * as React from "react"

import { cn } from "../../lib/utils"

/**
 * A text field. `size="touch"` makes it 44 px high, for a field a thumb
 * reaches on a phone (beside a `touch` Button or ToggleGroup); the native
 * `size` attribute (a width in characters) is not offered.
 */
function Input({ className, type, size = "default", ...props }: Omit<React.ComponentProps<"input">, "size"> & { size?: "default" | "touch" }) {
  return (
    <input
      type={type}
      data-slot="input"
      data-size={size}
      className={cn(
        size === "touch" ? "h-11" : "h-8",
        "w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 py-1 text-base transition-colors outline-none file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/(--control-focus-share) disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm dark:bg-input/(--control-fill) dark:disabled:bg-input/(--control-fill-disabled) dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40",
        className
      )}
      {...props}
    />
  )
}

export { Input }
