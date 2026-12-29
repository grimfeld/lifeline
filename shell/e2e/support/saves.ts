import type { Page } from "@playwright/test";

/**
 * Make every write of a Document fail, as a full disk would: the device's store
 * (IndexedDB, under Dexie) refuses each `put` into `documents`. `mend` lets
 * writes through again, `refused` counts those turned away. For the Not saved yet line (spec #897).
 */
export async function breakDocumentWrites(page: Page): Promise<{ mend: () => Promise<void>; refused: () => Promise<number> }> {
  await page.evaluate(() => {
    const w = window as unknown as { __brokenPut?: typeof IDBObjectStore.prototype.put; __refusedPuts?: number };
    if (w.__brokenPut) return;
    w.__refusedPuts = 0;
    const put = IDBObjectStore.prototype.put;
    w.__brokenPut = put;
    IDBObjectStore.prototype.put = function (this: IDBObjectStore, ...args: Parameters<typeof put>) {
      if (this.name === "documents") {
        w.__refusedPuts!++;
        throw new DOMException("The disk is full", "QuotaExceededError");
      }
      return put.apply(this, args);
    };
  });
  return {
    refused: () => page.evaluate(() => (window as unknown as { __refusedPuts?: number }).__refusedPuts ?? 0),
    mend: () =>
      page.evaluate(() => {
        const w = window as unknown as { __brokenPut?: typeof IDBObjectStore.prototype.put };
        if (w.__brokenPut) IDBObjectStore.prototype.put = w.__brokenPut;
        delete w.__brokenPut;
      }),
  };
}
