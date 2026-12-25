// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeAll, expect, it } from "vitest";
import { dayKey } from "../domain/aggregate";
import { useToday } from "./useToday";

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterEach(() => {
  document.body.innerHTML = "";
});

let clock = new Date(2026, 7, 16, 23, 59);
function Today() {
  return <span>{dayKey(useToday(() => clock))}</span>;
}

it("a new local day is noticed once the app is looked at again, without a reload", () => {
  const root = createRoot(document.body.appendChild(document.createElement("div")));
  act(() => root.render(<Today />));
  expect(document.body.textContent).toBe("2026-08-16");

  clock = new Date(2026, 7, 17, 0, 1);
  // Nothing redraws while the app is out of sight…
  expect(document.body.textContent).toBe("2026-08-16");
  // …and coming back to it shows the new day.
  act(() => void document.dispatchEvent(new Event("visibilitychange")));
  expect(document.body.textContent).toBe("2026-08-17");

  clock = new Date(2026, 7, 18, 0, 1);
  act(() => void window.dispatchEvent(new Event("focus")));
  expect(document.body.textContent).toBe("2026-08-18");
  act(() => root.unmount());
});
