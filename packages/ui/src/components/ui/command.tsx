"use client"

import * as React from "react"
import { Command as CommandPrimitive, defaultFilter, useCommandState } from "cmdk"
import { SearchIcon } from "lucide-react"

import { cn } from "../../lib/utils"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "./dialog"

function Command({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive>) {
  return (
    <CommandPrimitive
      data-slot="command"
      className={cn(
        "bg-popover text-popover-foreground flex h-full w-full flex-col overflow-hidden rounded-lg",
        className
      )}
      {...props}
    />
  )
}

/**
 * Says how many results the search left, politely, to a screen reader (WCAG 4.1.3).
 * Counts the rows a person can pick: cmdk's own count also takes in a disabled row
 * a search keeps, such as the palette's "Nothing found in your pages."
 * Recounts whenever the rows change, not only the search: a group rendering from a
 * deferred search swaps its rows a commit later, which cmdk's count can miss.
 */
function CommandStatus() {
  const search = useCommandState((state) => state.search)
  const filtered = useCommandState((state) => state.filtered.count)
  const ref = React.useRef<HTMLDivElement>(null)
  const [count, setCount] = React.useState(filtered)
  React.useLayoutEffect(() => {
    const root = ref.current?.closest("[cmdk-root]")
    if (!root) {
      setCount(filtered)
      return
    }
    const recount = () => setCount(root.querySelectorAll('[cmdk-item]:not([aria-disabled="true"])').length)
    recount()
    const observer = new MutationObserver(recount)
    observer.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ["aria-disabled"] })
    return () => observer.disconnect()
  }, [search, filtered])
  return (
    <div ref={ref} role="status" aria-live="polite" className="sr-only">
      {search ? (count === 1 ? "1 result" : `${count} results`) : ""}
    </div>
  )
}

function CommandDialog({
  title = "Command Palette",
  description = "Search for a command to run, or type to capture.",
  label = "Search commands",
  children,
  open,
  onOpenChange,
  filter,
}: {
  title?: string
  /** Read after the title when the dialog opens; visually hidden. */
  description?: string
  /** The search input's name: the placeholder alone is not one. */
  label?: string
  children: React.ReactNode
  open: boolean
  onOpenChange: (open: boolean) => void
  filter?: React.ComponentProps<typeof CommandPrimitive>["filter"]
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="overflow-hidden p-0"
      >
        <DialogHeader className="sr-only">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <Command label={label} filter={filter} className="[&_[cmdk-group-heading]]:text-muted-foreground **:data-[slot=command-input-wrapper]:h-12 [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group]]:px-2 [&_[cmdk-group]:not([hidden])_~[cmdk-group]]:pt-0 [&_[cmdk-input-wrapper]_svg]:h-5 [&_[cmdk-input-wrapper]_svg]:w-5 [&_[cmdk-input]]:h-12 [&_[cmdk-item]]:px-2 [&_[cmdk-item]]:py-3 [&_[cmdk-item]_svg]:h-5 [&_[cmdk-item]_svg]:w-5">
          {children}
          <CommandStatus />
        </Command>
      </DialogContent>
    </Dialog>
  )
}

function CommandInput({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.Input>) {
  return (
    <div
      data-slot="command-input-wrapper"
      className="flex h-9 items-center gap-2 border-b px-3"
    >
      <SearchIcon className="size-4 shrink-0 opacity-50" />
      <CommandPrimitive.Input
        data-slot="command-input"
        className={cn(
          "placeholder:text-muted-foreground flex h-10 w-full rounded-md bg-transparent py-3 text-sm outline-hidden disabled:cursor-not-allowed disabled:opacity-50",
          className
        )}
        {...props}
      />
    </div>
  )
}

function CommandList({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.List>) {
  return (
    <CommandPrimitive.List
      data-slot="command-list"
      className={cn(
        "max-h-[300px] scroll-py-1 overflow-x-hidden overflow-y-auto",
        className
      )}
      {...props}
    />
  )
}

function CommandEmpty({
  ...props
}: React.ComponentProps<typeof CommandPrimitive.Empty>) {
  return (
    <CommandPrimitive.Empty
      data-slot="command-empty"
      className="py-6 text-center text-sm"
      {...props}
    />
  )
}

function CommandGroup({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.Group>) {
  return (
    <CommandPrimitive.Group
      data-slot="command-group"
      className={cn(
        "text-foreground [&_[cmdk-group-heading]]:text-muted-foreground overflow-hidden p-1 [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-medium",
        className
      )}
      {...props}
    />
  )
}

function CommandSeparator({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.Separator>) {
  return (
    <CommandPrimitive.Separator
      data-slot="command-separator"
      className={cn("bg-border -mx-1 h-px", className)}
      {...props}
    />
  )
}

function CommandItem({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.Item>) {
  return (
    <CommandPrimitive.Item
      data-slot="command-item"
      className={cn(
        "data-[selected=true]:bg-accent data-[selected=true]:text-accent-foreground [&_svg:not([class*='text-'])]:text-muted-foreground relative flex cursor-default items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-hidden select-none data-[disabled=true]:pointer-events-none data-[disabled=true]:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className
      )}
      {...props}
    />
  )
}

function CommandShortcut({
  className,
  ...props
}: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="command-shortcut"
      className={cn(
        "text-muted-foreground ml-auto text-xs tracking-widest",
        className
      )}
      {...props}
    />
  )
}

export {
  defaultFilter as commandDefaultFilter,
  useCommandState,
  Command,
  CommandDialog,
  CommandInput,
  CommandList,
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandShortcut,
  CommandSeparator,
}
