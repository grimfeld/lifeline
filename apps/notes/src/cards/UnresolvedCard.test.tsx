// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { buildLinkIndex, type Document, type DocumentTypeDef } from "@lifeline/core";

const type = (id: string): DocumentTypeDef => ({ id, label: id, titleRule: "name", body: "required", fields: [], linkable: true, builtIn: true });
const day = (title: string, body: string): Document => ({
  id: title, title, body, type: "daily", folder: "", tags: [], createdAt: title, updatedAt: "", deleted: 0,
});
const index = buildLinkIndex([day("2026-08-01", "[[Apple]]"), day("2026-08-02", "[[Zebra]]")], [type("daily")]);

vi.mock("@lifeline/core", async (original) => ({ ...(await original<typeof import("@lifeline/core")>()), useLinkIndex: () => index }));

import { notesApp } from "../index";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
});

const card = notesApp.cards!.find((c) => c.id === "notes.unresolved")!;

describe("the Unresolved links Card ordered newest first", () => {
  it("offers the order among its sorts", () => {
    const sort = card.settings!.sort!;
    expect(sort.kind === "select" && sort.options.map((o) => o.label)).toEqual(["Most mentioned", "Name", "Newest first"]);
  });

  it("lists the name linked last on top", () => {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    const Card = card.component;
    act(() => root!.render(<MemoryRouter><Card settings={{ sort: "newest" }} configure={() => {}} /></MemoryRouter>));
    expect([...host.querySelectorAll("li > span:first-child")].map((s) => s.textContent)).toEqual(["Zebra", "Apple"]);
  });

  it("says so in its instance title", () => {
    const title = card.instanceTitle as (s: Record<string, unknown>) => string;
    expect(title({ sort: "newest" })).toBe("Unresolved links · newest first");
    expect(title({ sort: "count" })).toBe("");
  });
});
