// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { EditorView } from "@codemirror/view";
import type { LinkIndex } from "@lifeline/core";
import { MarkdownEditor } from "./MarkdownEditorImpl";
import type { EditorContext } from "./editorExtensions";

/** The writing row follows the text's focus, whatever the page hands the editor in the same moment. */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
document.createRange = () => ({ setStart() {}, setEnd() {}, getClientRects: () => [], getBoundingClientRect: () => ({ left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }) }) as unknown as Range;

vi.mock("@lifeline/core", async (original) => ({ ...(await original<typeof import("@lifeline/core")>()), useAttachments: () => NONE }));
const NONE: never[] = [];

let root: Root;
/** A save landed: the page hands over a new link index, and the context made from it, in one render. */
const saved = () => root.render(<MarkdownEditor value="Say hello" onChange={() => {}} index={{ byId: new Map() } as unknown as LinkIndex} context={{ docDate: null } as unknown as EditorContext} />);
const row = () => document.querySelector("[role=toolbar][aria-label='Markdown actions']");
const text = () => EditorView.findFromDOM(document.querySelector<HTMLElement>(".cm-editor")!)!.contentDOM;
/** Past the moment CodeMirror waits before it announces a focus change. */
const settle = () => act(() => new Promise<void>((r) => setTimeout(r, 30)));

beforeEach(async () => {
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () => saved());
});
afterEach(async () => {
  await act(async () => root.unmount());
  document.body.innerHTML = "";
});

it("goes when the text loses focus just as a save lands", async () => {
  await act(async () => text().focus());
  await settle();
  expect(row()).not.toBeNull();

  await act(async () => (text().blur(), saved()));
  await settle();
  expect(row()).toBeNull();
});

it("comes when the text is tapped just as a save lands", async () => {
  await act(async () => (text().focus(), saved()));
  await settle();
  expect(row()).not.toBeNull();
});
