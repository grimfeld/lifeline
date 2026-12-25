// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, beforeAll, expect, it } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { documentsTable, initApps, putDocument } from "@lifeline/core";
import { statsApp } from "../index";
import { SingleStatCard } from "./SingleStatCard";

/** Single stat keeps its period total and adds today against the Daily quota (ADR 0139). */
beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  initApps([statsApp]);
});
afterEach(() => documentsTable().clear());

it("adds today against the Quota and the Streak to the period total", async () => {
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
        <SingleStatCard settings={{ stat: stat.id, period: "month" }} configure={() => {}} />
      </MemoryRouter>,
    ),
  );
  const text = () => document.body.textContent?.replace(/\s+/g, " ") ?? "";
  for (let i = 0; i < 100 && !text().includes("130 / 100"); i++) await act(() => new Promise((r) => setTimeout(r, 10)));
  expect(text()).toContain("330push-upslast 30 days");
  expect(text()).toContain("130 / 100 push-ups today");
  expect(text()).toContain("Daily quota met");
  expect(text()).toContain("3 day streak · best 3");
  act(() => root.unmount());
});
