// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { createRoot } from "react-dom/client";
import { act } from "react";
import { MemoryRouter } from "react-router";
import { expect, it } from "vitest";
import { initApps } from "@lifeline/core";
import type { Memory } from "../domain/types";
import { Remembered } from "./Remembered";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
initApps([]);

it("a Memory with no photo shows its title as its picture, a long one ending in an ellipsis", async () => {
  const memory = { id: "m", title: "The evening we missed the last ferry and slept in the car", body: "", date: "2020-05-01" } as Memory;
  const host = document.createElement("div");
  document.body.append(host);
  await act(async () =>
    createRoot(host).render(
      <MemoryRouter>
        <Remembered recalled={{ memory, another: false }} today="2026-06-14" onAnother={() => {}} />
      </MemoryRouter>,
    ),
  );
  const clamped = host.querySelector("[aria-hidden] .line-clamp-3")!;
  expect(clamped.textContent).toBe(memory.title);
  // Clamping sets `display`: `flex` on the same element undoes it, and the title is cut mid-line.
  expect(clamped.classList.contains("flex")).toBe(false);
});
