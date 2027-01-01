import { afterEach, beforeAll, vi } from "vitest";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { documentsTable, getDocument, initApps, peekPartOf, putDocument, useDocument, useDocumentType, type AppManifest, type DaylogProvider, type DateStr, type Document } from "@lifeline/core";
import { toast, Toaster } from "@lifeline/ui";
import { PEEK_WRITE_DELAY } from "./components/WorkPeekFields";

/**
 * An App's Peek part under test (#574): rendered in jsdom against the real
 * Core (its store on fake IndexedDB, which the test file imports first), live
 * as the Peek frame renders it — it re-renders on every save. A one-field
 * edit is checked here, not in e2e: find the control by its label, edit it as
 * a person would, then read what was stored once the Peek's write delay is out.
 *
 * A test file opens with `// @vitest-environment jsdom` and
 * `import "fake-indexeddb/auto"`, then calls `peekTests([theApp])`.
 *
 * Each test gets 20 s, not vitest's 5 s: the helpers below sleep on real
 * timers (an edit settles, a read waits out the write delay), which several
 * `pnpm check` runs on one machine stretch past 5 s (#644). The setting holds
 * for the calling test file only.
 */
export function peekTests(apps: AppManifest[]): void {
  vi.setConfig({ testTimeout: PEEK_TEST_TIMEOUT });
  initApps(apps);
  beforeAll(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    // What Radix's menus, selects and popovers, and a toast's button, ask of a browser jsdom is not.
    globalThis.ResizeObserver ??= class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
    Element.prototype.scrollIntoView ??= () => {};
    Element.prototype.hasPointerCapture ??= () => false;
    Element.prototype.setPointerCapture ??= () => {};
    Element.prototype.releasePointerCapture ??= () => {};
    // A desktop-wide window: no media query matches.
    window.matchMedia ??= (query: string) => ({ matches: false, media: query, onchange: null, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => false }) as MediaQueryList;
  });
  afterEach(async () => {
    act(() => root?.unmount());
    root = null;
    document.body.innerHTML = "";
    await documentsTable().clear();
  });
}

/** A Peek test's budget: about four times the worst case seen under parallel checks (#644). */
export const PEEK_TEST_TIMEOUT = 20_000;

let root: Root | null = null;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function LivePeek({ id }: { id: string }) {
  const doc = useDocument(id);
  const part = peekPartOf(useDocumentType(doc?.type));
  return doc && part ? <part.Part doc={doc} /> : null;
}

/** Put the Documents in order (a later one may name an earlier one's id as `$0`, `$1`…), peek the last, and return their ids. */
export async function peekNew(...docs: (Partial<Document> & { type: string } & Record<string, unknown>)[]): Promise<string[]> {
  const ids: string[] = [];
  for (const d of docs) {
    const filled = Object.fromEntries(Object.entries(d).map(([k, v]) => [k, typeof v === "string" && /^\$\d+$/.test(v) ? ids[Number(v.slice(1))] : v]));
    ids.push((await putDocument({ title: "", body: "", ...filled } as Partial<Document> & { type: string })).id);
  }
  await peek(ids[ids.length - 1]!);
  return ids;
}

/** Show this Document's Peek part (in place of any shown before), once it has drawn. */
export async function peek(id: string): Promise<void> {
  act(() => root?.unmount());
  document.body.innerHTML = "";
  root = createRoot(document.body.appendChild(document.createElement("div")));
  act(() =>
    root!.render(
      // The Peek frame sits inside the shell's router: a part may link.
      <MemoryRouter>
        <LivePeek id={id} />
      </MemoryRouter>,
    ),
  );
  for (let i = 0; i < 100 && !document.body.firstElementChild?.hasChildNodes(); i++) await settle(10);
  if (!document.body.firstElementChild?.hasChildNodes()) throw new Error(`The Peek of ${id} drew nothing`);
}

/**
 * Draw any piece of an App under test (in place of what was shown before) —
 * the stage's frame, a Player — inside a router, as the shell draws it; once
 * it has drawn. The same jsdom and live store as a Peek; find its controls
 * with `control`, act with `click`.
 */
export async function show(node: ReactNode): Promise<void> {
  act(() => root?.unmount());
  document.body.innerHTML = "";
  root = createRoot(document.body.appendChild(document.createElement("div")));
  act(() => root!.render(<MemoryRouter>{node}</MemoryRouter>));
  for (let i = 0; i < 100 && !document.body.firstElementChild?.hasChildNodes(); i++) await settle(10);
}

/** Let the store answer and React draw. */
export const settle = (ms = 20) => act(() => sleep(ms));

/** Settle until `check` holds (a draw, or a read of the store), for about a second at most; whether it held. */
export async function until(check: () => boolean | Promise<boolean>): Promise<boolean> {
  for (let i = 0; i < 100 && !(await check()); i++) await settle(10);
  return check();
}

/** The Field `key` of Document `id` as stored, once the Peek's write delay is out. */
export async function stored(id: string, key: string): Promise<unknown> {
  await settle(PEEK_WRITE_DELAY + 150);
  return (await getDocument(id))?.[key];
}

/** The text of `el` less what is hidden from a screen reader (a key hint). */
function spokenText(el: Element): string {
  const copy = el.cloneNode(true) as Element;
  copy.querySelectorAll("[aria-hidden='true']").forEach((hidden) => hidden.remove());
  return copy.textContent ?? "";
}

/** What a screen reader names `el`: its aria-label, what labels it, else its text. */
function nameOf(el: HTMLElement): string {
  const by = el.getAttribute("aria-labelledby");
  const labels = "labels" in el ? [...((el as HTMLInputElement).labels ?? [])] : [];
  const name =
    el.getAttribute("aria-label") ??
    (by ? by.split(" ").map((i) => document.getElementById(i)?.textContent ?? "").join(" ") : labels.length ? labels.map((l) => l.textContent).join(" ") : spokenText(el));
  return (name ?? "").replace(/\s+/g, " ").trim();
}

/** Every control named `name` (exactly, or matching), of `role` when given. */
function controls(name: string | RegExp, role?: string): HTMLElement[] {
  const selector = role ? (role === "button" ? `button, [role="button"]` : `[role="${role}"]`) : `input, textarea, select, button, [role]`;
  return [...document.querySelectorAll<HTMLElement>(selector)].filter((el) => (typeof name === "string" ? nameOf(el) === name : name.test(nameOf(el))));
}

/** The one control named `name` (exactly, or matching), of `role` when given; throws when none or several. */
export function control(name: string | RegExp, role?: string): HTMLElement {
  const hits = controls(name, role);
  if (hits.length !== 1) throw new Error(`${hits.length} controls named ${String(name)}${role ? ` (${role})` : ""}`);
  return hits[0]!;
}

/** Whether any control named `name` is drawn (a guarded Field has none). */
export const has = (name: string | RegExp, role?: string): boolean => controls(name, role).length > 0;

/** Type `text` into the field named `name`, over what it holds. */
export async function fill(name: string, text: string): Promise<void> {
  const el = control(name) as HTMLInputElement | HTMLTextAreaElement;
  act(() => {
    el.focus();
    const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value")!.set!;
    setter.call(el, text);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await settle();
}

/** Leave the field named `name`. */
export async function leave(name: string): Promise<void> {
  const el = control(name);
  act(() => el.blur());
  await settle();
}

/** Press `key` in the control named `name`. */
export async function press(name: string, key: string): Promise<void> {
  const el = control(name);
  act(() => {
    el.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
  });
  await settle();
}

/**
 * Click `el`, as a mouse does: pointer down and up, then click. React draws between
 * them, as in a browser: a Select opens on the press and ignores that press's release,
 * so a list drawn only after it would ignore the release that picks an option instead.
 */
export async function click(el: HTMLElement): Promise<void> {
  const init = { bubbles: true, cancelable: true, button: 0, pointerType: "mouse" };
  act(() => void el.dispatchEvent(new PointerEvent("pointerdown", init)));
  act(() => void el.dispatchEvent(new PointerEvent("pointerup", init)));
  act(() => el.click());
  await settle();
}

/** Open the combobox named `name` and pick its option `option`. */
export async function choose(name: string, option: string | RegExp): Promise<void> {
  await click(control(name, "combobox"));
  await click(control(option, "option"));
}

/**
 * The kit's Date picker named `label` (it is named by its label and the day it
 * shows: "Finished, Tue 3 Nov 2026", "Finished, No date"), whatever the day.
 */
export const datePicker = (label: string): HTMLElement => control(new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}, `), "button");

/**
 * Whether the Date picker named `label` shows `day` (`YYYY-MM-DD`), read from
 * its name as the picker writes it ("Finished, Tue 3 Nov 2026", the browser's
 * locale): a required picker reads "Pick a day" when empty, never "No date".
 */
export function pickerShows(label: string, day: DateStr): boolean {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  const shown = new Intl.DateTimeFormat(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" }).format(new Date(y, m - 1, d)).replace(/,/g, "");
  return has(`${label}, ${shown}`, "button");
}

/**
 * The kit's calendar inside `scope` (a selector and a space, or "" for the
 * page), stepped to `day`'s month with its arrows: `day`'s button, or null
 * when the calendar can't reach it (an arrow disabled on the way).
 */
async function calendarDay(scope: string, day: DateStr): Promise<HTMLElement | null> {
  const cell = () => document.querySelector<HTMLElement>(`${scope}[role="gridcell"][data-day="${day}"]:not([data-outside]) button`);
  for (let i = 0; !cell() && i < 24; i++) {
    const shown = document.querySelector<HTMLElement>(`${scope}[role="gridcell"]:not([data-outside])`)?.dataset.day ?? "";
    const name = day < shown ? "Go to the Previous Month" : "Go to the Next Month";
    const arrow = [...document.querySelectorAll<HTMLButtonElement>(`${scope}button`)].find((b) => b.getAttribute("aria-label") === name);
    if (!arrow || arrow.disabled || arrow.getAttribute("aria-disabled") === "true") break;
    await click(arrow);
  }
  return cell();
}

/**
 * Pick `day` (`YYYY-MM-DD`, or "" for Clear) with the Date picker named
 * `label`: open its calendar, step to `day`'s month with its arrows, click the day.
 */
export async function pickDay(label: string, day: string): Promise<void> {
  await click(datePicker(label));
  const target = day ? await calendarDay("", day) : [...document.querySelectorAll<HTMLElement>('[data-slot="date-picker-panel"] button')].find((b) => b.textContent === "Clear");
  if (!target) throw new Error(`The calendar of ${label} doesn't offer ${day || "Clear"}`);
  await click(target);
  await settle();
}

/**
 * Draw `daylog`'s lines of `day` as links, as the Daylog Surface draws them,
 * and return their targets once `count` have drawn (sorted), for a test that
 * a work's line opens its page.
 */
export async function daylogLinks(daylog: DaylogProvider, day: DateStr, count: number): Promise<(string | null)[]> {
  function Lines() {
    return (
      <ul>
        {daylog.useItems(day).map((it) => (
          <li key={it.key}>
            <a href={it.href}>{`${it.kind} ${it.title}`}</a>
          </li>
        ))}
      </ul>
    );
  }
  const hrefs = () => [...document.querySelectorAll("a")].map((a) => a.getAttribute("href"));
  await show(<Lines />);
  if (!(await until(() => hrefs().length === count))) throw new Error(`The Daylog drew ${hrefs().length} lines, not ${count}`);
  return hrefs().sort();
}

/** As `show`, with the kit's Toaster beside it and earlier toasts gone: for a test that reads a toast or uses its action. */
export async function showWithToasts(node: ReactNode): Promise<void> {
  act(() => void toast.dismiss());
  await show(
    <>
      {node}
      <Toaster />
    </>,
  );
}

/** Whether a toast offers Another day (ADR 0142), as after a finish. Needs `showWithToasts`. */
export const offersAnotherDay = (): boolean => has("Another day", "button");

/**
 * Correct what a toast just reported through its Another day (ADR 0142):
 * press it (the latest, when several toasts offer one), then pick `day` in its
 * dialog's calendar, which opens on the stamped day's month and steps to
 * `day`'s with its arrows.
 */
export async function anotherDay(day: DateStr): Promise<void> {
  if (!(await until(offersAnotherDay))) throw new Error("No toast offers Another day");
  await click(controls("Another day", "button").at(-1)!);
  await until(() => !!document.querySelector('[role="dialog"] [role="grid"]'));
  const cell = await calendarDay('[role="dialog"] ', day);
  if (!cell) throw new Error(`The Another day calendar doesn't offer ${day}`);
  await click(cell);
  await settle();
}
