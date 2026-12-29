import * as React from "react"

import { cn } from "../../lib/utils"

/**
 * One choice among a few, each a card with its name and a line on what it
 * does: real radio buttons, a card at least 44 px tall at every width (the
 * phone's touch size). `value` is what is saved, so a save that fails leaves
 * the earlier choice checked. Name the group with `legend`, or point
 * `aria-labelledby` at the section's own heading.
 */
function RadioCards<V extends string>({
  name,
  value,
  options,
  onValueChange,
  legend,
  className,
  ...props
}: {
  name: string
  value: V
  options: readonly { value: V; label: string; blurb?: React.ReactNode }[]
  onValueChange: (next: NoInfer<V>) => void
  legend?: React.ReactNode
  className?: string
  "aria-labelledby"?: string
}) {
  const id = React.useId()
  return (
    <fieldset data-slot="radio-cards" className={cn("flex min-w-0 flex-col gap-2", className)} {...props}>
      {legend && <legend className="mb-2 text-base font-medium">{legend}</legend>}
      {options.map((o, i) => (
        <label
          key={o.value}
          className="hover:bg-accent has-[:checked]:border-primary has-[:focus-visible]:ring-ring/(--focus-share) flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border px-3 py-2.5 has-[:focus-visible]:ring-3"
        >
          <input
            type="radio"
            name={name}
            value={o.value}
            checked={value === o.value}
            onChange={() => onValueChange(o.value)}
            aria-labelledby={`${id}-${i}`}
            aria-describedby={o.blurb ? `${id}-${i}-blurb` : undefined}
            className="accent-primary mt-0.5 size-4 shrink-0 outline-none"
          />
          <span className="flex min-w-0 flex-col">
            <span id={`${id}-${i}`} className="text-sm font-medium break-words">
              {o.label}
            </span>
            {o.blurb && (
              <span id={`${id}-${i}-blurb`} className="text-muted-foreground text-sm break-words">
                {o.blurb}
              </span>
            )}
          </span>
        </label>
      ))}
    </fieldset>
  )
}

export { RadioCards }
