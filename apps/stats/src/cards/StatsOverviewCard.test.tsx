// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, beforeAll, expect, it } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { documentsTable, initApps, putDocument } from "@lifeline/core";
import { statsApp } from "../index";
import { StatsOverviewCard } from "./StatsOverviewCard";

/** The Stats Card's row reads a Daily quota as the tile does (ADR 0139). */
beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  initApps([statsApp]);
});
afterEach(() => documentsTable().clear());

it("headlines today against the quota, with its Streak and met said", async () => {
  const stat = await putDocument({ type: "stat", title: "Push-ups", kind: "additive", unit: "push-ups", color: "blue", defaultIncrement: 10, quota: 100 } as never);
  for (const [ago, value] of [[2, 100], [1, 100], [0, 130]] as const) {
    const day = new Date();
    day.setDate(day.getDate() - ago);
    await putDocument({ type: "stat_entry", statId: stat.id, value, item: "", ts: day.toISOString() } as never);
  }
  const root = createRoot(document.body.appendChild(document.createElement("div")));
  act(() =>
    root.render(
      <MemoryRouter>
        <StatsOverviewCard />
      </MemoryRouter>,
    ),
  );
  const row = () => document.querySelector("li")?.textContent?.replace(/\s+/g, " ") ?? "";
  for (let i = 0; i < 100 && !row().includes("130 / 100"); i++) await act(() => new Promise((r) => setTimeout(r, 10)));
  expect(row()).toContain("130 / 100push-ups");
  expect(row()).toContain("Daily quota met");
  expect(document.querySelector('li [title="Current streak"]')!.textContent!.trim()).toBe("3");
  act(() => root.unmount());
});
