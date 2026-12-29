import { beforeEach, expect, it, vi } from "vitest";

const core = vi.hoisted(() => ({ docs: new Map<string, { id: string; body: string }>(), patched: 0 }));
vi.mock("@lifeline/core", () => ({
  // As the store reads one: a Document Private has locked over reads as none (ADR 0038).
  getDocument: async (id: string) => core.docs.get(id),
  patchDocument: async (id: string, patch: (current: { body: string }) => { body: string } | null) => {
    const next = patch({ body: "- [ ] locked" });
    if (next) core.patched++;
    void id;
  },
}));
vi.mock("@lifeline/ui", () => ({ toast: { success: () => {}, error: () => {} } }));

import { patchBody } from "./taskTick";

beforeEach(() => {
  core.docs.clear();
  core.patched = 0;
});

it("writes nothing to a Document it cannot read (locked in Private, or gone), and says so", async () => {
  await expect(patchBody("hidden", () => "- [x] locked")).rejects.toThrow();
  expect(core.patched).toBe(0);
});

it("writes a Document it can read", async () => {
  core.docs.set("open", { id: "open", body: "- [ ] a" });
  await patchBody("open", () => "- [x] a");
  expect(core.patched).toBe(1);
});
