// @vitest-environment jsdom
import { createRoot } from "react-dom/client";
import { act } from "react";
import { expect, it, vi } from "vitest";
import { AttachmentImage } from "./AttachmentImage";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock("@lifeline/core", async (original) => {
  const attachments = [{ id: "a", name: "damaged.gif", mime: "image/gif", size: 1 }];
  return { ...(await original<object>()), useAttachments: () => attachments, attachmentUrl: () => Promise.resolve("blob:image") };
});

it("an image this browser can't draw says so by its name, not with a broken picture", async () => {
  const host = document.createElement("div");
  document.body.append(host);
  await act(async () => createRoot(host).render(<AttachmentImage name="damaged.gif" />));
  await act(async () => void host.querySelector("img")!.dispatchEvent(new Event("error")));
  expect(host.querySelector("img")).toBeNull();
  expect(host.textContent).toBe("This image can't be shown — damaged.gif");
});
