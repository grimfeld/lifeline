import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// The kit's light and dark token sets (globals.css), which a ThemeScope switches
// between with its `light` / `dark` class (ADR 0143); the kit has no Node types to
// read its own CSS, so the shell does.
const css = readFileSync(fileURLToPath(new URL("../../packages/ui/src/styles/globals.css", import.meta.url)), "utf8");

describe("the kit's token sets", () => {
  /** The declarations of the first rule whose selector list is exactly `selector`. */
  const block = (selector: RegExp) => {
    const m = new RegExp(`^${selector.source}\\s*\\{([^}]*)\\}`, "m").exec(css);
    return m ? Object.fromEntries([...m[1]!.matchAll(/--([\w-]+):\s*([^;]+);/g)].map(([, k, v]) => [k, v!.trim()])) : null;
  };

  it("declares the light set under a `light` class too, so a light area inside a dark page is light", () => {
    const light = block(/:root,\s*\.light/);
    expect(light).not.toBeNull();
    expect(light!.background).toBe("oklch(1 0 0)");
    expect(light!.foreground).toBe("oklch(0.145 0 0)");
  });

  it("re-declares every colour the dark set changes, so either class flips the whole set", () => {
    const light = block(/:root,\s*\.light/)!;
    const dark = block(/\.dark/)!;
    for (const name of Object.keys(dark)) expect(light, name).toHaveProperty(name);
  });
});
