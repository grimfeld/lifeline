/** What a Radix layer's `onInteractOutside` hands over, as far as this reads it. */
interface Outside {
  target: EventTarget | null;
  preventDefault(): void;
}

/**
 * A kit Dialog's or Sheet's `onInteractOutside`: a press on a toast (its Undo,
 * its Another day) counts as inside, so it doesn't close the Dialog or the
 * Peek it was raised from. The caller's own handler runs after.
 */
export function keepToastsInside<E extends Outside>(handler?: (event: E) => void): (event: E) => void {
  return (event) => {
    if (event.target instanceof Element && event.target.closest("[data-sonner-toaster]")) event.preventDefault();
    handler?.(event);
  };
}
