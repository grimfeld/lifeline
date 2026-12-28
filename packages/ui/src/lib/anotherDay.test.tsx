// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { toast } from "sonner";
import { Toaster } from "../components/ui/sonner";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "../components/ui/dialog";
import { dayValueOf } from "../components/ui/date-value";
import { toastWithAnotherDay } from "./anotherDay";
import { keepToastsInside } from "./keepToastsInside";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root.render(<Toaster />));
});
afterEach(async () => {
  vi.useRealTimers();
  // The dialog's state outlives the Toaster: close a dialog a test left open (Escape), so the next one starts without it.
  if (dialog()) await act(async () => void document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
  act(() => toast.dismiss());
  act(() => root.unmount());
  host.remove();
});

const settle = (ms = 20) => act(() => new Promise((r) => setTimeout(r, ms)));

async function until(check: () => boolean, ms = 2000): Promise<boolean> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (check()) return true;
    await settle();
  }
  return check();
}

const button = (name: string) => [...document.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent?.trim() === name);
const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]');
const dayCell = (day: string) => document.querySelector<HTMLButtonElement>(`[role="gridcell"][data-day="${day}"]:not([data-outside]) button`);

async function openAnotherDay(day: string, correct: (day: string) => unknown, title = "Dune") {
  act(() => toastWithAnotherDay(`${title} — watched.`, { title, day, correct }));
  expect(await until(() => !!button("Another day"))).toBe(true);
  await act(async () => button("Another day")!.click());
  expect(await until(() => !!dialog())).toBe(true);
}

it("the toast's Another day opens the calendar on the day, and a picked day goes to the operation at once", async () => {
  const picked: string[] = [];
  await openAnotherDay("2026-03-10", (day) => void picked.push(day));
  expect(dialog()!.textContent).toContain("Dune");
  expect(dayCell("2026-03-10")?.getAttribute("aria-selected") ?? dayCell("2026-03-10")?.closest("td")?.getAttribute("aria-selected")).toBe("true");
  await act(async () => dayCell("2026-03-05")!.click());
  expect(await until(() => picked.length === 1)).toBe(true);
  expect(picked).toEqual(["2026-03-05"]);
  // Picked, it saves and closes: no Save button (ADR 0087).
  expect(await until(() => dialog() === null)).toBe(true);
});

it("days after today can't be picked", async () => {
  // Mid-month, so the month shown has later days to check. Only the clock's reading is faked: the helpers keep their real timers.
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 2, 15, 12));
  const today = dayValueOf(new Date());
  await openAnotherDay(today, () => {});
  const later = [...document.querySelectorAll<HTMLElement>('[role="gridcell"][data-day]:not([data-outside])')].filter((td) => td.dataset.day! > today);
  expect(later.length).toBeGreaterThan(0);
  for (const td of later) expect(td.querySelector("button")!.disabled).toBe(true);
  expect(dayCell(today)!.disabled).toBe(false);
});

it("a refusal shows as an error toast, and the dialog stays to pick again", async () => {
  await openAnotherDay("2026-03-10", () => {
    throw new Error("Finished can't be before Started (Sun 8 Mar 2026).");
  });
  await act(async () => dayCell("2026-03-05")!.click());
  expect(await until(() => document.body.textContent!.includes("Finished can't be before Started (Sun 8 Mar 2026)."))).toBe(true);
  expect(document.querySelector('[data-type="error"]')).not.toBeNull();
  expect(dialog()).not.toBeNull();
});

it("a very long title wraps in the dialog instead of spilling out", async () => {
  const title = "A".repeat(300);
  await openAnotherDay("2026-03-10", () => {}, title);
  const named = [...dialog()!.querySelectorAll<HTMLElement>("*")].find((el) => el.children.length === 0 && el.textContent?.includes(title));
  expect(named).toBeDefined();
  expect(named!.className).toMatch(/wrap-anywhere|truncate/);
});

it("the toast carries no Undo: the action is Another day alone", async () => {
  await openAnotherDay("2026-03-10", () => {});
  expect(button("Undo")).toBeUndefined();
});

it("closing the dialog puts focus back where it was before the toast's button", async () => {
  const opener = document.createElement("button");
  opener.textContent = "Finish";
  document.body.append(opener);
  opener.focus();
  act(() => toastWithAnotherDay("Dune — watched.", { title: "Dune", day: "2026-03-10", correct: () => {} }));
  expect(await until(() => !!button("Another day"))).toBe(true);
  act(() => button("Another day")!.focus());
  await act(async () => button("Another day")!.click());
  expect(await until(() => !!dialog())).toBe(true);
  await act(async () => dayCell("2026-03-05")!.click());
  expect(await until(() => dialog() === null)).toBe(true);
  expect(await until(() => document.activeElement === opener)).toBe(true);
  opener.remove();
});

it("over an open modal Dialog (a Peek, a palette dialog), which turns the page's pointer events off, the toasts still take a press", async () => {
  act(() =>
    root.render(
      <>
        <Dialog open>
          <DialogContent>
            <DialogTitle>Water the plants</DialogTitle>
            <DialogDescription>A Peek</DialogDescription>
          </DialogContent>
        </Dialog>
        <Toaster />
      </>,
    ),
  );
  act(() => toastWithAnotherDay("Water the plants done", { title: "Water the plants", day: "2026-03-10", correct: () => {} }));
  expect(await until(() => !!button("Another day"))).toBe(true);
  expect(document.body.style.pointerEvents).toBe("none");
  expect(document.querySelector<HTMLElement>("[data-sonner-toaster]")!.style.pointerEvents).toBe("auto");
});

it("a press on a toast is inside every kit Dialog and Sheet: it doesn't close them", () => {
  const press = (target: Element) => {
    const e = { target, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
    keepToastsInside()(e);
    return e.defaultPrevented;
  };
  const toaster = document.querySelector("[data-sonner-toaster]") ?? document.body.appendChild(Object.assign(document.createElement("section"), {}));
  toaster.setAttribute("data-sonner-toaster", "");
  const inToast = toaster.appendChild(document.createElement("button"));
  expect(press(inToast)).toBe(true);
  expect(press(document.body)).toBe(false);
});
