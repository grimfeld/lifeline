import { describe, expect, it } from "vitest";
import { initialSaveQueue, notSaved, retryDelay, saveQueue, saveState, type SaveEvent, type SaveQueue, toRetry } from "./saveQueue";

function run(events: SaveEvent[], start: SaveQueue = initialSaveQueue()): SaveQueue {
  return events.reduce(saveQueue, start);
}

describe("the save queue's state", () => {
  it("is saved before anything is written", () => {
    expect(saveState(initialSaveQueue())).toBe("saved");
  });

  it("is saving while a write is on its way, and saved once it lands", () => {
    expect(saveState(run([{ type: "start", id: 1 }]))).toBe("saving");
    expect(saveState(run([{ type: "start", id: 1 }, { type: "done", id: 1 }]))).toBe("saved");
  });

  it("is saving until every write in flight has landed", () => {
    const q = run([{ type: "start", id: 1 }, { type: "start", id: 2 }, { type: "done", id: 1 }]);
    expect(saveState(q)).toBe("saving");
    expect(saveState(saveQueue(q, { type: "done", id: 2 }))).toBe("saved");
  });

  it("is failed when a write fails, and stays so through the retry until one lands", () => {
    const failed = run([{ type: "start", id: 1 }, { type: "fail", id: 1 }]);
    expect(saveState(failed)).toBe("failed");
    const retrying = saveQueue(failed, { type: "start", id: 2 });
    expect(saveState(retrying), "the line doesn't flicker away while Try now works").toBe("failed");
    expect(saveState(saveQueue(retrying, { type: "done", id: 2 }))).toBe("saved");
  });

  it("stays failed when a write started before the failure lands: it didn't carry the failed edit", () => {
    const q = run([
      { type: "start", id: 1 },
      { type: "start", id: 2 },
      { type: "fail", id: 1 },
      { type: "done", id: 2 },
    ]);
    expect(saveState(q)).toBe("failed");
    expect(saveState(run([{ type: "start", id: 3 }, { type: "done", id: 3 }], q))).toBe("saved");
  });

  it("is failed again when the retry fails too", () => {
    const q = run([{ type: "start", id: 1 }, { type: "fail", id: 1 }, { type: "start", id: 2 }, { type: "fail", id: 2 }]);
    expect(saveState(q)).toBe("failed");
  });

  it("is offline once a write lands with no connection: saved on the device", () => {
    const q = run([{ type: "online", online: false }, { type: "start", id: 1 }, { type: "done", id: 1 }]);
    expect(saveState(q)).toBe("offline");
    expect(saveState(saveQueue(q, { type: "online", online: true }))).toBe("saved");
  });

  it("starts offline when the device has no connection", () => {
    expect(saveState(initialSaveQueue(false))).toBe("offline");
  });
});

describe("notSaved: whether the Not saved yet line shows", () => {
  it("shows only for a failed save", () => {
    expect(notSaved(run([{ type: "start", id: 1 }, { type: "fail", id: 1 }]))).toBe(true);
    expect(notSaved(run([{ type: "start", id: 1 }]))).toBe(false);
    expect(notSaved(initialSaveQueue())).toBe(false);
  });

  it("doesn't show offline: the page is saved on the device", () => {
    expect(notSaved(run([{ type: "online", online: false }, { type: "start", id: 1 }, { type: "done", id: 1 }]))).toBe(false);
  });
});

describe("what a failed write puts back", () => {
  it("is all of it, when no later write carried any", () => {
    expect(toRetry({ title: "Moor", body: "one" }, 3, { title: 3, body: 3 })).toEqual({ title: "Moor", body: "one" });
  });

  it("leaves out what a later write carried: Try now must not write older text over newer", () => {
    expect(toRetry({ title: "Moor", body: "one" }, 3, { title: 3, body: 4 })).toEqual({ title: "Moor" });
    expect(toRetry({ body: "one" }, 3, { body: 4 })).toEqual({});
  });
});

describe("how long a failing save waits before the next try", () => {
  it("grows after each failure in a row, up to a minute", () => {
    expect([1, 2, 3, 4, 5, 6, 7, 500].map(retryDelay)).toEqual([3000, 6000, 12_000, 24_000, 48_000, 60_000, 60_000, 60_000]);
  });
});
