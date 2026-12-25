// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, beforeAll, expect, it } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { documentsTable, initApps, putDocument } from "@lifeline/core";
import { statsApp } from "../index";
import { HabitsCard } from "./HabitsCard";

/** Daily marks lists Stats with a Daily quota beside Boolean Stats (ADR 0139). */
beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  initApps([statsApp]);
});
afterEach(() => documentsTable().clear());

async function logDaysAgo(statId: string, ago: number, value: number) {
  const day = new Date();
  day.setDate(day.getDate() - ago);
  await putDocument({ type: "stat_entry", statId, value, item: "", ts: day.toISOString() } as never);
}

it("shows a Stat with a Quota with today against it, its Streak, met days and quick log", async () => {
  const stat = (title: string, kind: string, quota = 0) =>
    putDocument({ type: "stat", title, kind, unit: kind === "additive" ? "push-ups" : "", color: "blue", defaultIncrement: 10, quota } as never);
  const pushups = await stat("Push-ups", "additive", 100);
  await stat("Stretching", "boolean");
  await stat("Water", "additive");
  await logDaysAgo(pushups.id, 2, 100);
  await logDaysAgo(pushups.id, 1, 100);
  await logDaysAgo(pushups.id, 0, 40);

  const root = createRoot(document.body.appendChild(document.createElement("div")));
  act(() =>
    root.render(
      <MemoryRouter>
        <HabitsCard />
      </MemoryRouter>,
    ),
  );
  const rows = () => [...document.querySelectorAll("li")];
  const row = () => rows().find((r) => r.textContent!.includes("Push-ups"));
  const text = () => row()?.textContent?.replace(/\s+/g, " ") ?? "";
  for (let i = 0; i < 100 && !text().includes("40 / 100"); i++) await act(() => new Promise((r) => setTimeout(r, 10)));

  expect(rows().map((r) => r.querySelector("span")!.textContent)).toEqual(expect.arrayContaining(["Push-ups", "Stretching"]));
  expect(rows()).toHaveLength(2);
  expect(text()).toContain("40 / 100 push-ups today");
  expect(text()).toContain("2d");
  expect(text()).not.toContain("Daily quota met");
  expect(row()!.querySelector('[role="img"]')!.getAttribute("aria-label")).toBe("Daily quota met on 2 of the last 14 days");
  expect(row()!.querySelector('button[aria-label="Log Push-ups"]')).not.toBeNull();
  act(() => root.unmount());
});
