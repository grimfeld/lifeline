import "fake-indexeddb/auto";
import { afterEach, expect, it, vi } from "vitest";
import { attachmentUrl, type Attachment } from "./attachments";
import { initApps } from "./registry";
import { pb } from "./data/pb";

initApps([]);

afterEach(() => vi.restoreAllMocks());

it("offline, an Attachment whose bytes never reached this device says so", async () => {
  vi.spyOn(pb.files, "getToken").mockRejectedValue(new Error("Something went wrong."));
  const att = { id: "elsewhere", name: "elsewhere.jpg", mime: "image/jpeg", size: 9, file: "x.jpg" } as Attachment;
  await expect(attachmentUrl(att)).rejects.toThrow("Not on this device yet");
});
