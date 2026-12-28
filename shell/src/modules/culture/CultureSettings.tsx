import { useId } from "react";
import { Page, PageHeader, toast } from "@lifeline/ui";
import { LIFELINE_THEME, saveModuleTheme, useCurrentWorkspace } from "@lifeline/core";
import { CULTURE_THEME } from "./cultureTheme";

const CHOICES = [
  { id: LIFELINE_THEME.id, name: "Lifeline's theme", blurb: "Culture looks like the rest of Lifeline." },
  {
    id: CULTURE_THEME.id,
    name: "Culture's theme",
    blurb: "Near-black with a lime accent and fonts of its own, in Culture and what opens from it. Dark for now.",
  },
] as const;

/**
 * Culture's Settings (#849): which theme Culture wears (ADR 0143), Lifeline's
 * until Culture's is chosen. The choice is the Workspace's, synced, so it holds
 * on every device; what shows checked is what is saved, so a save that fails
 * leaves the earlier choice checked, and a toast says so.
 */
export function CultureSettings() {
  const ws = useCurrentWorkspace();
  const id = useId();
  const current = ws?.appearance?.modules?.culture === CULTURE_THEME.id ? CULTURE_THEME.id : LIFELINE_THEME.id;

  async function choose(themeId: string) {
    try {
      await saveModuleTheme("culture", themeId === CULTURE_THEME.id ? themeId : undefined);
    } catch (err) {
      console.error("[culture] the theme was not saved", err);
      toast.error("The theme couldn't be saved. Try again.");
    }
  }

  return (
    <Page>
      <PageHeader title="Settings" />
      <fieldset className="flex min-w-0 flex-col gap-2">
        <legend className="mb-2 text-base font-medium">Theme</legend>
        {CHOICES.map((c) => (
          <label
            key={c.id}
            className="hover:bg-accent has-[:checked]:border-primary has-[:focus-visible]:ring-ring/50 flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border px-3 py-2.5 has-[:focus-visible]:ring-3"
          >
            <input
              type="radio"
              name="culture-theme"
              value={c.id}
              checked={current === c.id}
              onChange={() => void choose(c.id)}
              aria-labelledby={`${id}-${c.id}`}
              aria-describedby={`${id}-${c.id}-blurb`}
              className="accent-primary mt-0.5 size-4 shrink-0 outline-none"
            />
            <span className="flex min-w-0 flex-col">
              <span id={`${id}-${c.id}`} className="text-sm font-medium break-words">
                {c.name}
              </span>
              <span id={`${id}-${c.id}-blurb`} className="text-muted-foreground text-sm break-words">
                {c.blurb}
              </span>
            </span>
          </label>
        ))}
      </fieldset>
    </Page>
  );
}
