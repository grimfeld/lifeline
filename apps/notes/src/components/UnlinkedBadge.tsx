/** The count of names not linked, on a corner of the button opening a Journal page's links; nothing at none. */
export function UnlinkedBadge({ count }: { count: number }) {
  if (count <= 0) return null;
  return <span className="bg-primary text-primary-foreground text-2xs absolute -top-1 -right-1 min-w-4 rounded-full px-1 leading-4 tabular-nums">{count}</span>;
}
