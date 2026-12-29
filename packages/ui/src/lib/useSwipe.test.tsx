// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createPortal } from "react-dom";
import { useSwipe } from "./useSwipe";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let host: HTMLElement;
const swiped = vi.fn();

function Page({ enabled = true, exclude }: { enabled?: boolean; exclude?: "marked" }) {
  return (
    <div {...useSwipe(swiped, enabled, exclude && { exclude })}>
      <p id="plain">plain</p>
      <div data-no-swipe>
        <button id="tab">tab</button>
      </div>
      <div contentEditable suppressContentEditableWarning>
        <span id="written">written</span>
      </div>
      <input id="field" />
      <div id="wide" style={{ overflowX: "auto" }}>
        <span id="in-wide">wide</span>
      </div>
      {createPortal(<div id="sheet">sheet</div>, document.body)}
    </div>
  );
}

beforeEach(() => {
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  swiped.mockReset();
  vi.useFakeTimers();
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  window.getSelection()!.removeAllRanges();
  vi.useRealTimers();
});

const show = (node: React.ReactNode = <Page />) => act(() => root.render(node));
const el = (id: string) => document.getElementById(id)!;

function touch(target: Element, type: "touchstart" | "touchend", x: number, y: number) {
  const e = new Event(type, { bubbles: true });
  const touches = [{ identifier: 0, clientX: x, clientY: y }];
  Object.defineProperties(e, { touches: { value: type === "touchend" ? [] : touches }, changedTouches: { value: touches } });
  act(() => void target.dispatchEvent(e));
}

/** A finger down on `id`, moved by (dx, dy), lifted `ms` later. */
function drag(id: string, dx: number, { dy = 0, ms = 100, during }: { dy?: number; ms?: number; during?: () => void } = {}) {
  touch(el(id), "touchstart", 200, 200);
  during?.();
  vi.advanceTimersByTime(ms);
  touch(el(id), "touchend", 200 + dx, 200 + dy);
}

describe("useSwipe", () => {
  it("steps on for a flick to the left, back for one to the right", () => {
    show();
    drag("plain", -60);
    drag("plain", 60);
    expect(swiped.mock.calls).toEqual([[1], [-1]]);
  });

  it("ignores a slow drag, a short one and a mostly vertical one", () => {
    show();
    drag("plain", -100, { ms: 351 });
    drag("plain", -59);
    drag("plain", -80, { dy: 60 });
    expect(swiped).not.toHaveBeenCalled();
  });

  it("never starts where the finger means something else", () => {
    show();
    Object.defineProperties(el("wide"), { scrollWidth: { value: 600 }, clientWidth: { value: 300 } });
    for (const id of ["tab", "written", "field", "in-wide", "sheet"]) drag(id, -100);
    expect(swiped).not.toHaveBeenCalled();
  });

  it("with `exclude: \"marked\"` stops only in a data-no-swipe area (the Calendar)", () => {
    show(<Page exclude="marked" />);
    drag("tab", -100);
    expect(swiped).not.toHaveBeenCalled();
    drag("field", -100);
    drag("written", -100);
    expect(swiped.mock.calls).toEqual([[1], [1]]);
  });

  it("with `exclude: \"marked\"` still takes no pinch and keeps the thresholds", () => {
    show(<Page exclude="marked" />);
    drag("plain", -100, { ms: 351 });
    drag("plain", -59);
    const e = new Event("touchstart", { bubbles: true });
    const two = [{ identifier: 1, clientX: 200, clientY: 200 }, { identifier: 2, clientX: 220, clientY: 200 }];
    Object.defineProperties(e, { touches: { value: two }, changedTouches: { value: two } });
    act(() => void el("plain").dispatchEvent(e));
    touch(el("plain"), "touchend", 100, 200);
    expect(swiped).not.toHaveBeenCalled();
  });

  it("is not taken from selecting text", () => {
    show();
    drag("plain", -100, { during: () => window.getSelection()!.selectAllChildren(el("plain")) });
    expect(swiped).not.toHaveBeenCalled();
  });

  it("is not taken from a two-finger pinch, nor from a second finger lifted", () => {
    show();
    const fingers = (target: Element, type: "touchstart" | "touchend", touches: { identifier: number; clientX: number }[], changed: { identifier: number; clientX: number }[]) => {
      const e = new Event(type, { bubbles: true });
      const at = (ts: { identifier: number; clientX: number }[]) => ts.map((t) => ({ ...t, clientY: 200 }));
      Object.defineProperties(e, { touches: { value: at(touches) }, changedTouches: { value: at(changed) } });
      act(() => void target.dispatchEvent(e));
    };
    // A pinch: one finger down, a second joins, both spread and lift.
    fingers(el("plain"), "touchstart", [{ identifier: 1, clientX: 200 }], [{ identifier: 1, clientX: 200 }]);
    fingers(el("plain"), "touchstart", [{ identifier: 1, clientX: 200 }, { identifier: 2, clientX: 220 }], [{ identifier: 2, clientX: 220 }]);
    vi.advanceTimersByTime(100);
    fingers(el("plain"), "touchend", [{ identifier: 1, clientX: 120 }], [{ identifier: 2, clientX: 320 }]);
    fingers(el("plain"), "touchend", [], [{ identifier: 1, clientX: 120 }]);
    // Another finger than the one put down, lifted far away.
    fingers(el("plain"), "touchstart", [{ identifier: 3, clientX: 200 }], [{ identifier: 3, clientX: 200 }]);
    vi.advanceTimersByTime(100);
    fingers(el("plain"), "touchend", [{ identifier: 3, clientX: 200 }], [{ identifier: 4, clientX: 320 }]);
    expect(swiped).not.toHaveBeenCalled();
  });

  it("leaves the screen's edges to the system's own back and forward gesture", () => {
    show();
    for (const [from, to] of [[5, 160], [window.innerWidth - 5, window.innerWidth - 160]] as const) {
      touch(el("plain"), "touchstart", from, 200);
      touch(el("plain"), "touchend", to, 200);
    }
    expect(swiped).not.toHaveBeenCalled();
    // The Calendar pages from the edge too, as it always has.
    show(<Page exclude="marked" />);
    touch(el("plain"), "touchstart", 5, 200);
    touch(el("plain"), "touchend", 160, 200);
    expect(swiped.mock.calls).toEqual([[-1]]);
  });

  it("is not taken from moving around a page zoomed in with two fingers", () => {
    Object.defineProperty(window, "visualViewport", { configurable: true, value: { scale: 2 } });
    try {
      show();
      drag("plain", -100);
      expect(swiped).not.toHaveBeenCalled();
    } finally {
      Reflect.deleteProperty(window, "visualViewport");
    }
  });

  it("does nothing when disabled", () => {
    show(<Page enabled={false} />);
    drag("plain", -100);
    expect(swiped).not.toHaveBeenCalled();
  });
});
