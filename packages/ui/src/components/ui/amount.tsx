import type { ComponentProps } from "react"

import { cn } from "../../lib/utils"

/**
 * An amount of money inside other text or markup (spec #953): the amounts' face
 * (`font-amount`, which a theme may name), and never broken across lines. An
 * element that holds one amount and nothing else takes the two classes itself,
 * `font-amount whitespace-nowrap`, rather than a span inside it.
 */
function Amount({ className, ...props }: ComponentProps<"span">) {
  return <span className={cn("font-amount whitespace-nowrap", className)} {...props} />
}

export { Amount }
