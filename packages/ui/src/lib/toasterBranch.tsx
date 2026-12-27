import { useSyncExternalStore } from "react"
import { FocusScope } from "radix-ui/internal"

/**
 * The Toaster as a focus branch of every kit Dialog and Sheet (the Peek): a
 * modal traps focus inside itself, and the Toaster sits outside it, at the
 * app's root, so a toast raised from inside one (Undo, Another day) could not
 * be reached by keyboard (sonner's Alt+T, then Tab). Each mounted Toaster
 * hands its node here (`toasterRef`); an open Dialog or Sheet renders
 * `ToasterBranches`, which registers each as a branch of its focus scope, so
 * focus may move to a toast and stay there. Nothing else outside the modal is
 * let in.
 */
let nodes: readonly HTMLElement[] = []
const listeners = new Set<() => void>()
const changed = (next: readonly HTMLElement[]) => {
  nodes = next
  for (const l of listeners) l()
}

/** A kit Toaster's ref: its node is a branch while it is mounted. */
export function toasterRef(node: HTMLElement | null): (() => void) | undefined {
  if (!node) return undefined
  changed([...nodes, node])
  return () => changed(nodes.filter((n) => n !== node))
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => void listeners.delete(l)
}

function Branch({ node }: { node: HTMLElement }) {
  FocusScope.useFocusScopeBranch(node)
  return null
}

/** Inside a kit Dialog's or Sheet's content: every mounted Toaster joins its focus scope. */
export function ToasterBranches() {
  const toasters = useSyncExternalStore(subscribe, () => nodes, () => nodes)
  return toasters.map((node, i) => <Branch key={i} node={node} />)
}
