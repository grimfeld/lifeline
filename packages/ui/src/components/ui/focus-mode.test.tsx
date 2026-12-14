// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { FocusMode, FocusModeHost, FocusModeScope, useFocusMode } from "./focus-mode";
import { PhoneDock, PhoneDockHost } from "./phone-dock";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  // A phone: a PhoneDock pours its controls into the Phone dock, outside the page.
  window.matchMedia = ((q: string) => ({ matches: true, media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

/** A Module's chrome as a layout draws it: its navigation, unless what it holds is in focus mode, which it draws in its host. */
function Chrome({ children }: { children: React.ReactNode }) {
  const focused = useFocusMode();
  return (
    <>
      {!focused && <nav>Module navigation</nav>}
      <main hidden={focused}>{children}</main>
      <FocusModeHost />
      <PhoneDockHost />
    </>
  );
}

/** What is visible: hidden elements left out, as a person sees it. */
function seen(el: Element): string {
  return [...el.childNodes].map((n) => (n instanceof HTMLElement ? (n.hidden ? "" : seen(n)) : (n.textContent ?? ""))).join("");
}

let setRunning: (v: boolean) => void = () => {};
function Page() {
  const [running, set] = useState(false);
  setRunning = set;
  return (
    <>
      <PhoneDock>
        <span>Page tabs</span>
      </PhoneDock>
      {running ? (
        <FocusMode>
          <p>The card</p>
          <PhoneDock>
            <span>Its own dock</span>
          </PhoneDock>
        </FocusMode>
      ) : (
        <p>The board</p>
      )}
    </>
  );
}

describe("FocusMode", () => {
  it("hides the chrome of its scope while it is shown, and brings it back once it is gone", () => {
    act(() =>
      root.render(
        <FocusModeScope>
          <Chrome>
            <Page />
          </Chrome>
        </FocusModeScope>,
      ),
    );
    expect(seen(host)).toBe("Module navigationThe boardPage tabs");
    act(() => setRunning(true));
    // The page stays mounted, out of sight, its dock with it; what focus mode holds is drawn in the host.
    expect(seen(host)).toBe("The cardIts own dock");
    expect(host.querySelector("[data-slot=focus-mode]")?.textContent).toBe("The card");
    act(() => setRunning(false));
    expect(seen(host)).toBe("Module navigationThe boardPage tabs");
  });

  it("in a scope whose chrome has no host, draws in place and hides nothing", () => {
    act(() =>
      root.render(
        <FocusModeScope>
          <main>
            <Page />
          </main>
          <PhoneDockHost />
        </FocusModeScope>,
      ),
    );
    act(() => setRunning(true));
    // No room to take over: what focus mode holds stays in the page, and the page's dock with it.
    expect(seen(host)).toBe("The cardPage tabsIts own dock");
  });

  it("outside any scope only shows what it holds", () => {
    act(() =>
      root.render(
        <FocusMode>
          <p>The card</p>
        </FocusMode>,
      ),
    );
    expect(host.textContent).toBe("The card");
  });
});
