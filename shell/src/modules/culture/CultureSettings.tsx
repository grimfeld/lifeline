import { Page, PageHeader, RadioCards, toast } from "@lifeline/ui";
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
      <RadioCards
        legend="Theme"
        name="culture-theme"
        value={current}
        options={CHOICES.map((c) => ({ value: c.id, label: c.name, blurb: c.blurb }))}
        onValueChange={(themeId) => void choose(themeId)}
      />
    </Page>
  );
}
