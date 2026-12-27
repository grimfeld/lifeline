import "fake-indexeddb/auto";
import { beforeAll, describe, expect, it } from "vitest";
import { db, openDb, WORKSPACES } from "./data/db";
import { saveAppTheme, saveModuleTheme, saveScheme } from "./themes";
import { createWorkspace, currentWorkspace } from "./workspaces";

describe("saving a Workspace's theme choice", () => {
  beforeAll(async () => {
    openDb([], []);
    await createWorkspace("Personal", ["culture"]);
  });

  const stored = async () => {
    // Reopened, as after a reload: what is read is what was written down.
    db().close();
    await db().open();
    return (await currentWorkspace())!;
  };

  it("keeps each choice beside the others", async () => {
    await saveModuleTheme("culture", "paper");
    await saveAppTheme("books", "ink");
    await saveScheme("device");
    expect((await stored()).appearance).toEqual({ scheme: "device", modules: { culture: "paper" }, apps: { books: "ink" } });
  });

  it("drops a choice given no theme", async () => {
    await saveModuleTheme("culture", undefined);
    await saveAppTheme("books", undefined);
    expect((await stored()).appearance).toEqual({ scheme: "device", modules: {}, apps: {} });
  });

  it("queues the Workspace for sync, like any other change to it", async () => {
    await db()._outbox.clear();
    await saveScheme("light");
    expect((await db()._outbox.toArray()).map((r) => r.collection)).toContain(WORKSPACES);
  });
});
