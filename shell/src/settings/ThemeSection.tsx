import { useId } from "react";
import { RadioCards, toast } from "@lifeline/ui";
import { saveScheme, schemeOf, useCurrentWorkspace, type Scheme } from "@lifeline/core";
import { SunMoon } from "lucide-react";

const CHOICES: readonly { value: Scheme; label: string; blurb: string }[] = [
  { value: "dark", label: "Dark", blurb: "Light text on a dark page." },
  { value: "light", label: "Light", blurb: "Dark text on a light page." },
  { value: "device", label: "Match my device", blurb: "Dark or light as this device is set, and it changes when the device does." },
];

/**
 * Settings' Theme (#850, ADR 0143): Lifeline's light or dark, the Workspace's
 * choice, synced, so it holds on every device in it; dark until it chooses.
 * What shows checked is what is saved, so a save that fails leaves the
 * earlier choice checked, and a toast says so.
 */
export function ThemeSection() {
  const ws = useCurrentWorkspace();
  const heading = useId();

  async function choose(scheme: string) {
    try {
      await saveScheme(scheme as Scheme);
    } catch (err) {
      console.error("[settings] the theme was not saved", err);
      toast.error("The theme couldn't be saved. Try again.");
    }
  }

  return (
    <section className="flex flex-col gap-3">
      <div>
        <h2 id={heading} className="flex items-center gap-2 text-base font-medium">
          <SunMoon className="size-4" /> Theme
        </h2>
        <p className="text-muted-foreground text-sm break-words">
          Dark or light, for the Hub, every Module and every page.{ws && ` It belongs to ${ws.name}, on every device.`}
        </p>
      </div>
      <RadioCards name="theme" aria-labelledby={heading} value={schemeOf(ws)} options={CHOICES} onValueChange={(s) => void choose(s)} />
    </section>
  );
}
