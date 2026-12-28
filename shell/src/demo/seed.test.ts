// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { expect, it, vi } from "vitest";
import { db, initApps } from "@lifeline/core";
import { repairPlaces } from "./repair";
import { seedDemoIfNeeded } from "./seed";

vi.mock("./repair", () => ({ repairPlaces: vi.fn() }));

initApps([]);

it("opens a life already written even when its remembered places can't be repaired", async () => {
  await db()._meta.put({ key: "demo:seeded", value: "2026-12-28" });
  vi.mocked(repairPlaces).mockRejectedValue(new Error("no read"));
  const logged = vi.spyOn(console, "error").mockImplementation(() => {});
  const show = vi.fn();
  await seedDemoIfNeeded(show);
  expect(show).toHaveBeenCalledOnce();
  expect(logged).toHaveBeenCalledOnce();
  expect((await db()._meta.get("demo:seeded"))?.value).toBe("2026-12-28");
});
