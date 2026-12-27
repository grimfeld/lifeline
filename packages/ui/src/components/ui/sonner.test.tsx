// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { toast } from "sonner";
import { Toaster } from "./sonner";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
/** The device's own light or dark, which the toasts must not follow. */
let deviceDark = false;
beforeEach(() => {
  window.matchMedia = ((q: string) => ({
    matches: /prefers-color-scheme: dark/.test(q) && deviceDark,
    media: q,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => toast.dismiss());
  act(() => root.unmount());
  host.remove();
  document.documentElement.className = "";
});

const settle = () => act(() => new Promise((r) => setTimeout(r, 20)));
const worn = () => document.querySelector("[data-sonner-toaster]")?.getAttribute("data-sonner-theme");

it.each([
  ["dark", false],
  ["light", true],
])("wears the page's %s, not the device's, and follows it live", async (scheme, dark) => {
  deviceDark = dark;
  document.documentElement.className = scheme;
  act(() => root.render(<Toaster />));
  act(() => void toast("Saved"));
  await settle();
  expect(worn()).toBe(scheme);

  const other = scheme === "dark" ? "light" : "dark";
  await act(async () => void (document.documentElement.className = other));
  await settle();
  expect(worn()).toBe(other);
});
