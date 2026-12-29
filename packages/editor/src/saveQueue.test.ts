import { describe, expect, it } from "vitest";
import { caughtUp, extended, initialSaveQueue, newest, notSaved, retryDelay, saveQueue, saveState, type SaveEvent, type SaveQueue, takenBack, toRetry } from "./saveQueue";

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

describe("what was written and the store hasn't shown yet", () => {
  const trails = extended(extended({}, { body: "a", title: "Moor" }, { body: "b" }), { body: "a", title: "Moor" }, { body: "c" });

  it("is the last value written, through every older one the store may still show", () => {
    expect(newest(trails)).toEqual({ body: "c" });
    expect(newest(caughtUp(trails, { body: "a" }))).toEqual({ body: "c" });
    expect(newest(caughtUp(trails, { body: "b" }))).toEqual({ body: "c" });
  });

  it("is nothing once the store shows it, or shows a change made elsewhere", () => {
    expect(caughtUp(trails, { body: "c" })).toEqual({});
    expect(caughtUp(trails, { body: "from the phone" })).toEqual({});
  });

  it("is news when the store goes back to a value older than one it has shown", () => {
    expect(caughtUp(caughtUp(trails, { body: "b" }), { body: "a" })).toEqual({});
  });

  it("is nothing once the store shows a value written, changed and written back", () => {
    expect(caughtUp({ title: ["Moor", "Fen", "Moor"] }, { title: "Moor" })).toEqual({});
  });

  it("goes back to the write before, when the last one fails", () => {
    expect(newest(takenBack(trails, { body: "c" }))).toEqual({ body: "b" });
    expect(takenBack(takenBack(trails, { body: "c" }), { body: "b" })).toEqual({});
  });
});
