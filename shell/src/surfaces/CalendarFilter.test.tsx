// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import { setHiddenKinds } from "./calendarHiddenKinds";
import { useHiddenHeldKinds } from "./CalendarFilter";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("leaves every hidden kind out while the Workspace hasn't loaded, so none flashes", () => {
  setHiddenKinds(["chore"]);
  const seen: string[][] = [];
  function Probe() {
    seen.push(useHiddenHeldKinds().hidden);
    return null;
  }
  const root = createRoot(document.createElement("div"));
  act(() => root.render(<Probe />));
  expect(seen[0]).toEqual(["chore"]);
  act(() => root.unmount());
});
