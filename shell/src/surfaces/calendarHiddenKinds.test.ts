// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CalendarKind } from "@lifeline/core";

// The kinds the general Calendar's Filter hides are kept on this device: they
// come back after a reload, and every place showing them (Filter, Settings)
// sees a change at once.

/** The store as a fresh page load finds it: nothing in memory, only what the device kept. */
const reload = async () => {
  vi.resetModules();
  return import("./calendarHiddenKinds");
};

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

beforeEach(() => localStorage.clear());

describe("hidden kinds", () => {
  it("are none on a device that never hid one", async () => {
    const { hiddenKinds } = await reload();
    expect(hiddenKinds()).toEqual([]);
  });

  it("survive a reload", async () => {
    const first = await reload();
    first.setHiddenKinds(["chore", "subscription"]);
    const { hiddenKinds } = await reload();
    expect(hiddenKinds()).toEqual(["chore", "subscription"]);
  });

  it("come back on after Clear, across a reload too", async () => {
    const first = await reload();
    first.setHiddenKinds(["task"]);
    first.setHiddenKinds([]);
    const { hiddenKinds } = await reload();
    expect(hiddenKinds()).toEqual([]);
  });

  it("forget what is no kind, as a device that kept an older list", async () => {
    localStorage.setItem("lifeline:calendar-hidden-kinds", JSON.stringify(["chore", "openings", 3]));
    const { hiddenKinds } = await reload();
    expect(hiddenKinds()).toEqual(["chore"]);
  });

  it("read as none when the device kept something that is no list", async () => {
    localStorage.setItem("lifeline:calendar-hidden-kinds", "{not json");
    const { hiddenKinds } = await reload();
    expect(hiddenKinds()).toEqual([]);
  });

  it("reach every place that shows them when one changes them", async () => {
    const { useHiddenKinds } = await reload();
    let change: ((kinds: CalendarKind[]) => void) | undefined;
    function Place({ name }: { name: string }) {
      const [hidden, setHidden] = useHiddenKinds();
      change = setHidden;
      return createElement("p", { "data-place": name }, hidden.join(","));
    }
    const root = createRoot(document.body.appendChild(document.createElement("div")));
    await act(async () => root.render([createElement(Place, { key: "f", name: "filter" }), createElement(Place, { key: "s", name: "settings" })]));
    act(() => change!(["event"]));
    expect(document.querySelector("[data-place=settings]")?.textContent).toBe("event");
    act(() => root.unmount());
  });
});
