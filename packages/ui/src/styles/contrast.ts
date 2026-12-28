/**
 * WCAG contrast for the kit's tokens, shared by the tests that prove a token set
 * readable (the kit's light and dark sets, a Module's theme). Test-only: nothing in
 * the app imports it, and it reads no file itself (pass `globals.css`'s text in).
 */

/** A colour as sRGB channels from 0 to 1, gamma-encoded as the browser composites them, and its alpha. */
export type Rgba = { rgb: [number, number, number]; alpha: number };

/** `#rrggbb`, `#rrggbbaa`, `oklch(L C H)` or `oklch(L C H / a)` (L and a as numbers or percentages), as the browser reads it. */
export function parse(colour: string): Rgba {
  const hex = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(colour);
  if (hex) {
    const rgb = [0, 2, 4].map((i) => parseInt(hex[1]!.slice(i, i + 2), 16) / 255) as [number, number, number];
    return { rgb, alpha: hex[2] ? parseInt(hex[2], 16) / 255 : 1 };
  }
  const ok = /^oklch\(\s*([\d.]+)(%?)\s+([\d.]+)\s+([\d.]+)\s*(?:\/\s*([\d.]+)(%?))?\s*\)$/.exec(colour);
  if (!ok) throw new Error(`not a colour this helper reads: ${colour}`);
  const L = Number(ok[1]) / (ok[2] ? 100 : 1);
  const [C, h] = [Number(ok[3]), (Number(ok[4]) * Math.PI) / 180];
  const [a, b] = [C * Math.cos(h), C * Math.sin(h)];
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const linear = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
  const rgb = linear.map((c) => Math.min(1, Math.max(0, c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055))) as [number, number, number];
  return { rgb, alpha: ok[5] === undefined ? 1 : Number(ok[5]) / (ok[6] ? 100 : 1) };
}

/** `colour` at `share` (0 to 1) of its own alpha, laid over the opaque `ground`: `color-mix(in oklab, colour share, transparent)` drawn over it. */
export function over(colour: string | Rgba, share: number, ground: Rgba): Rgba {
  const { rgb, alpha } = typeof colour === "string" ? parse(colour) : colour;
  const a = alpha * share;
  return { rgb: rgb.map((c, i) => a * c + (1 - a) * ground.rgb[i]!) as [number, number, number], alpha: 1 };
}

/** WCAG's relative luminance of an opaque colour. */
export function luminance({ rgb }: Rgba): number {
  const [r, g, b] = rgb.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

/** WCAG's contrast ratio of two opaque colours, each a CSS colour or already parsed. */
export function contrast(a: string | Rgba, b: string | Rgba): number {
  const [hi, lo] = [luminance(typeof a === "string" ? parse(a) : a), luminance(typeof b === "string" ? parse(b) : b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

/** The custom properties of the first rule in `css` whose selector list is exactly `selector`, comments left out. */
export function tokenBlock(css: string, selector: RegExp): Record<string, string> {
  const m = new RegExp(`^${selector.source}\\s*\\{([^}]*)\\}`, "m").exec(css.replace(/\/\*[\s\S]*?\*\//g, ""));
  if (!m) throw new Error(`no ${selector.source} block in the stylesheet`);
  return Object.fromEntries([...m[1]!.matchAll(/--([\w-]+):\s*([^;]+);/g)].map(([, k, v]) => [k, v!.trim()]));
}

/** Every token an area wears in `scheme` by the kit's `globals.css` (its text), with a theme's own values over the kit's. */
export function wornTokens(css: string, scheme: "light" | "dark", own: Record<string, string> = {}): Record<string, string> {
  return { ...tokenBlock(css, /:root,\s*\[data-theme\]/), ...tokenBlock(css, scheme === "light" ? /:root,\s*\.light/ : /\.dark/), ...own };
}
