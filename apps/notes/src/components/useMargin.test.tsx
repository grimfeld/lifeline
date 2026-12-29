// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { useMargin } from "./JournalAside";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  vi.restoreAllMocks();
  localStorage.clear();
  document.body.innerHTML = "";
});

/** The margin's button, as the Day's dock holds it (laid out from the desk's width, `display: none` below it), and the margin with a link in it while shown. */
function Probe() {
  const margin = useMargin();
  return (
    <>
      <button ref={margin.buttonRef} onClick={margin.toggle}>
        {margin.shown ? "shown" : "hidden"}
      </button>
      {margin.shown && (
        <aside ref={margin.columnRef}>
          <a href="#ada">Ada</a>
        </aside>
      )}
    </>
  );
}

/** Lays the page out at the desk's width (the button has a box) or below it (none, as `display: none` gives). */
const atDesk = (desk: boolean) => vi.spyOn(HTMLElement.prototype, "getClientRects").mockReturnValue((desk ? [new DOMRect(0, 0, 28, 28)] : []) as unknown as DOMRectList);

const render = () => {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(<Probe />));
  return host;
};
const press = () => act(() => void window.dispatchEvent(new KeyboardEvent("keydown", { key: "\\", ctrlKey: true, cancelable: true })));

/** Ctrl+\ shows and hides the margin where it is a column, the desk; below it, where its button is hidden too, the key does nothing. */
describe("Ctrl+\\ and the margin", () => {
  it("hides and shows the margin at the desk, and keeps the choice", () => {
    atDesk(true);
    const host = render();
    press();
    expect(host.querySelector("button")!.textContent).toBe("hidden");
    expect(localStorage.getItem("lifeline.journal.margin")).toBe("hidden");
    press();
    expect(host.querySelector("button")!.textContent).toBe("shown");
  });

  it("hiding the margin with the focus in it leaves the focus on the margin's button, not the page's top", () => {
    atDesk(true);
    const host = render();
    host.querySelector("a")!.focus();
    press();
    expect(host.querySelector("aside")).toBeNull();
    expect(document.activeElement).toBe(host.querySelector("button"));
  });

  it("does nothing below the desk's width, keeping the desk's choice as it was", () => {
    atDesk(false);
    const host = render();
    press();
    expect(host.querySelector("button")!.textContent).toBe("shown");
    expect(localStorage.getItem("lifeline.journal.margin")).toBeNull();
  });
});
