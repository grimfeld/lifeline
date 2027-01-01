import { useState, type ComponentProps } from "react";
import { Button, useNarrow } from "@lifeline/ui";
import { Import } from "lucide-react";
import { ImportStatementDialog } from "./ImportStatementDialog";

/**
 * Import statement's button (spec #952), without its flow, for a page that runs
 * `ImportStatementDialog` itself. Thumb-sized in a narrow container.
 */
export function ImportStatementTrigger({ size, ...props }: ComponentProps<typeof Button>) {
  const narrow = useNarrow();
  return (
    <Button variant="outline" size={size ?? (narrow ? "touch" : "default")} {...props}>
      <Import /> Import statement
    </Button>
  );
}

/** The button with its flow: which Account first, then Import, as the Command does. */
export function ImportStatementButton(props: Omit<ComponentProps<typeof Button>, "onClick">) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <ImportStatementTrigger {...props} onClick={() => setOpen(true)} />
      {open && <ImportStatementDialog open onOpenChange={setOpen} />}
    </>
  );
}
