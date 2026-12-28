// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { DocumentTitleScope, useDocumentTitle } from "./useDocumentTitle";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
afterEach(() => {
  act(() => root?.unmount());
  root = null;
});

function show(node: React.ReactNode) {
  root ??= createRoot(document.createElement("div"));
  act(() => root!.render(node));
}

function Titled({ title, fallback }: { title: string; fallback?: boolean }) {
  useDocumentTitle(title, { fallback });
  return null;
}

/** Two Windows under the shell's fallback; `front` is the one in view. */
function Desk({ front, second = true }: { front: string; second?: boolean }) {
  return (
    <>
      <Titled title="Place" fallback />
      <DocumentTitleScope value={front === "Bases"}>
        <Titled title="Bases" />
      </DocumentTitleScope>
      <DocumentTitleScope value={front === "Calendar"}>{second && <Titled title="Calendar" />}</DocumentTitleScope>
    </>
  );
}

describe("useDocumentTitle", () => {
  it("prefers the page's own title to the place's, and falls back when the page goes", () => {
    show(<><Titled title="Calendar" /><Titled title="Place" fallback /></>);
    expect(document.title).toBe("Calendar · Lifeline");
    show(<><Titled title="" /><Titled title="Place" fallback /></>);
    expect(document.title).toBe("Place · Lifeline");
  });

  it("leaves the tab to the page in view when one behind it titles itself later", () => {
    show(<Desk front="Bases" second={false} />);
    show(<Desk front="Bases" />);
    expect(document.title).toBe("Bases · Lifeline");
  });

  it("follows the Window brought to the front", () => {
    show(<Desk front="Calendar" />);
    expect(document.title).toBe("Calendar · Lifeline");
    show(<Desk front="Bases" />);
    expect(document.title).toBe("Bases · Lifeline");
  });

  it("names the place when the page in view has no title of its own", () => {
    show(<Desk front="Untitled" />);
    expect(document.title).toBe("Place · Lifeline");
  });
});
