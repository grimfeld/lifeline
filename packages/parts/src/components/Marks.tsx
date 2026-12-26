import { Button, cn, Textarea, toast, Tip } from "@lifeline/ui";
import { Heart, Pencil, Star } from "lucide-react";
import { useEffect, useState } from "react";
import { RATING_MAX } from "../domain";

/**
 * Marks and the Review (CONTEXT.md) as plain controls over values, so a
 * work, a Part and a Group all offer exactly the same gestures: the heart,
 * whole stars (the current star again clears) and the body written in place.
 */

const ICON = { sm: "size-3.5", md: "size-4" } as const;

/** `touch`: 44 px, for a phone (the finish sheet). */
export function LikeButton({ liked, onToggle, className, touch = false }: { liked: boolean; onToggle: () => void; className?: string; touch?: boolean }) {
  return (
    // ui-allow: raw-colour — the heart and the stars keep their rose and amber
    <Button size={touch ? "touch" : "sm"} variant={liked ? "default" : "outline"} className={cn(!touch && "gap-1.5 px-2 text-xs", liked && "bg-rose-500 hover:bg-rose-500/90", className)} aria-pressed={liked} onClick={(e) => { e.stopPropagation(); onToggle(); }}>
      <Heart className={cn("size-3.5", liked && "fill-current")} /> {liked ? "Liked" : "Like"}
    </Button>
  );
}

/** `touch`: each star a 44 px target, for a phone (the finish sheet). */
export function Stars({ rating, onRate, size = "md", className, touch = false }: { rating: number; onRate: (n: number) => void; size?: keyof typeof ICON; className?: string; touch?: boolean }) {
  return (
    <div role="radiogroup" aria-label="Rating" className={cn("flex shrink-0 items-center gap-0.5", className)}>
      {Array.from({ length: RATING_MAX }, (_, i) => i + 1).map((n) => {
        const on = n <= rating;
        return (
          <Tip key={n} label={n === rating ? "Clear rating" : `${n} star${n > 1 ? "s" : ""}`}>
            <button
              type="button"
              role="radio"
              aria-checked={rating === n}
              // ui-allow: raw-colour — the heart and the stars keep their rose and amber
              className={cn("rounded transition-colors", touch && "flex size-11 items-center justify-center", on ? "text-amber-400" : "text-muted-foreground/40 hover:text-amber-300")}
              onClick={(e) => {
                e.stopPropagation();
                onRate(n === rating ? 0 : n);
              }}
            >
              <Star className={cn(ICON[size], on && "fill-current")} />
            </button>
          </Tip>
        );
      })}
    </div>
  );
}

/** The heart and the stars side by side, at reading size (`touch`: 44 px targets, for a phone). */
export function MarksControls({ liked, rating, onChange, touch = false }: { liked: boolean; rating: number; onChange: (patch: { liked?: boolean; rating?: number }) => void; touch?: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <LikeButton liked={liked} touch={touch} onToggle={() => onChange({ liked: !liked })} />
      <Stars rating={rating} touch={touch} onRate={(n) => onChange({ rating: n })} />
    </div>
  );
}

/** Read-only glance: "★4" and/or a heart. Nothing when unmarked. */
export function MarksGlance({ liked, rating, className }: { liked: boolean; rating: number; className?: string }) {
  if (!rating && !liked) return null;
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1", className)}>
      {rating > 0 && (
        <span className="inline-flex items-center gap-0.5 text-amber-500" title={`${rating} star${rating > 1 ? "s" : ""}`}>
          <Star className="size-3 fill-current" />
          <span className="tabular-nums">{rating}</span>
        </span>
      )}
      {liked && <Heart className="size-3 fill-current text-rose-500" aria-label="Liked" />}
    </span>
  );
}

/** "Average of its parts ★3.7" — a reading beside the Rating, never stored (Marks never roll up). */
export function AverageNote({ average, of }: { average: number; of: string }) {
  if (!average) return null;
  return (
    <span className="text-muted-foreground inline-flex items-center gap-1 text-xs">
      <Star className="size-3 fill-current text-amber-500/70" />
      <span className="tabular-nums">{average.toFixed(1)}</span> average of its {of}
    </span>
  );
}

/**
 * The Review: the body, read as written; "Write" / "Edit" opens it in place (`touch`: 44 px buttons, for a phone).
 * A save that rejects leaves the editor open with its text; `onSave` says why itself. `onDraft` hears the text being written, undefined once
 * the editor is closed, for a holder that can close over it (the finish sheet).
 */
export function ReviewEditor({ body, onSave, onDraft, label = "Review", touch = false }: { body: string; onSave: (body: string) => Promise<void> | void; onDraft?: (draft: string | undefined) => void; label?: string; touch?: boolean }) {
  const [draft, setDraft] = useState<string | undefined>();
  useEffect(() => onDraft?.(draft), [draft, onDraft]);
  const text = body.trim();

  if (draft !== undefined) {
    return (
      <div className="grid gap-2">
        <Textarea aria-label="Your take" autoFocus rows={5} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="What did you make of it? Markdown, [[links]] and #tags all count." />
        <div className="flex justify-end gap-2">
          <Button size={touch ? "touch" : "sm"} variant="ghost" onClick={() => setDraft(undefined)}>
            Cancel
          </Button>
          <Button
            size={touch ? "touch" : "sm"}
            onClick={() => {
              // A save that rejects has said why itself: the text stays, to try again.
              void Promise.resolve(onSave(draft)).then(
                () => {
                  toast.success(draft.trim() ? "Review saved" : "Review cleared");
                  setDraft(undefined);
                },
                () => {},
              );
            }}
          >
            Save
          </Button>
        </div>
      </div>
    );
  }
  return (
    <div className="grid min-w-0 gap-1">
      <div className="flex items-center justify-between gap-2">
        <div className="text-muted-foreground min-w-0 truncate text-[11px] tracking-wide uppercase">{label}</div>
        <Button size={touch ? "touch" : "xs"} variant="ghost" className="shrink-0" onClick={() => setDraft(body)}>
          <Pencil className="size-3" /> {text ? "Edit" : "Write"}
        </Button>
      </div>
      {text ? <p className="min-w-0 text-sm wrap-anywhere whitespace-pre-wrap">{text}</p> : <p className="text-muted-foreground text-sm italic">Nothing written yet.</p>}
    </div>
  );
}
