// Lifeline in light (#869, spec #850): the Modules swept off colours only ever seen
// on dark stay swept. `check:ui` reads the lines a change adds; this reads every line
// of those Modules. The token values' own contrast is themeTokens.test.ts's.
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { checkSource } from "./check-ui.mjs";

const SWEPT = ["cinema", "contacts", "discotheque", "ledger", "lifelevel", "mood", "pantry", "prices", "projects", "stats", "swearjar", "workout"].map((app) => `apps/${app}/src`).concat("packages/parts/src");

const root = new URL("..", import.meta.url);
const files = execFileSync("git", ["ls-files", "--", ...SWEPT], { cwd: root, encoding: "utf8" })
  .split("\n")
  .filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f));
const sources = files.map((file) => [file, readFileSync(new URL(file, root), "utf8")]);
/** `file:line` of every line `bad` accepts. */
const lines = (bad) => sources.flatMap(([file, source]) => source.split("\n").flatMap((line, i) => (bad(line) ? [`${file}:${i + 1}`] : [])));

test("no fixed palette colour, so no pair judged on dark only", () => {
  assert.deepEqual(
    sources.flatMap(([file, source]) => checkSource(source).filter((p) => p.r.id === "raw-colour").map((p) => `${file}:${p.line}`)),
    [],
  );
});

test("an accent or a chart colour names a token the kit declares", () => {
  const css = readFileSync(new URL("packages/ui/src/styles/globals.css", root), "utf8");
  const unknown = sources.flatMap(([file, source]) => [...source.matchAll(/var\(--(chart-[\w-]+)/g)].filter(([, name]) => !css.includes(`--${name}:`)).map(([, name]) => `${file}: --${name}`));
  assert.deepEqual(unknown, []);
});

// In light, a status colour on its own tint falls under 4.5:1: the tint carries the
// status and the words are the foreground (`text-foreground dark:text-warning`).
test("no status colour written on its own tint in light", () => {
  assert.deepEqual(lines((line) => ["success", "warning"].some((c) => new RegExp(`(?<![:\\w-])bg-${c}/1\\d`).test(line) && new RegExp(`(?<![:\\w-])text-${c}(?![\\w-])`).test(line))), []);
});

// White over a slot colour passes 4.5:1 in light only whole: at 90% it falls to 4:1.
test("no dimmed white words over a colour in light", () => {
  assert.deepEqual(lines((line) => /(?<![:\w-])text-white\/9\d/.test(line)), []);
});

// Muted words or a control's only mark (an unset star) at part strength fall under
// 3:1 in light: whole in light, faded on dark only (`dark:text-muted-foreground/40`).
test("no faded muted colour in light", () => {
  assert.deepEqual(lines((line) => /(?<![:\w-])text-muted-foreground\/\d/.test(line)), []);
});
