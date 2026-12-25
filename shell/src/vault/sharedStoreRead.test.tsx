// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import {
  allDocuments,
  createWorkspace,
  documentsTable,
  initApps,
  linkIndexBuilds,
  lockPrivate,
  putDocument,
  setCurrentWorkspace,
  setPrivatePassword,
  useAllDocuments,
  useAllDocumentsFresh,
  useLinkIndex,
  useLinkIndexFresh,
  type DocumentTypeDef,
} from "@lifeline/core";

/** What a reader of the shared list of Documents is given, from its first render on: never what an earlier reader left behind. */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const page: DocumentTypeDef = { id: "page", label: "Pages", titleRule: "name", body: "required", fields: [], builtIn: true, linkable: true };
initApps([{ id: "a", title: "A", types: [page], screens: [], cards: [], commands: [] }]);

/** Each render of a reader: the titles it was given, and whether they were called fresh. */
type Seen = { titles: string[]; fresh: boolean };
let root: Root | null = null;

function Reader({ seen }: { seen: Seen[] }) {
  const titles = useAllDocuments().filter((d) => d.type === "page").map((d) => d.title).sort();
  seen.push({ titles, fresh: useAllDocumentsFresh() });
  return null;
}

const wait = (ms: number) => act(() => new Promise<void>((r) => setTimeout(r, ms)));
const settled = (seen: Seen[], titles: string[]) =>
  vi.waitFor(async () => {
    await wait(5);
    expect(seen.at(-1)).toEqual({ titles, fresh: true });
  });

/** Mount a reader and return what it is given, render by render. */
function read(): Seen[] {
  const seen: Seen[] = [];
  root = createRoot(document.createElement("div"));
  act(() => root!.render(<Reader seen={seen} />));
  return seen;
}
async function leave() {
  act(() => root!.unmount());
  await wait(5);
}

beforeEach(() => documentsTable().clear());
afterEach(async () => {
  await leave();
  await act(async () => setCurrentWorkspace(""));
});

it("never gives a new reader what the store held before a change made while nothing was reading", async () => {
  await putDocument({ id: "p", type: "page", title: "Before" });
  await settled(read(), ["Before"]);
  await leave();
  await putDocument({ id: "p", type: "page", title: "After" });
  const seen = read();
  await settled(seen, ["After"]);
  expect(seen.flatMap((s) => s.titles)).not.toContain("Before");
});

it("never gives a new reader a Private Document once Private has locked", async () => {
  await setPrivatePassword("secret");
  await putDocument({ type: "page", title: "Hidden", folder: "Private" });
  await putDocument({ type: "page", title: "Open" });
  await settled(read(), ["Hidden", "Open"]);
  await leave();
  await lockPrivate();
  const seen = read();
  await settled(seen, ["Open"]);
  expect(seen.flatMap((s) => s.titles)).not.toContain("Hidden");
});

it("never gives a reader another Workspace's Documents after a switch, nor calls them fresh", async () => {
  const personal = await createWorkspace("Personal", []);
  const work = await createWorkspace("Work", []);
  setCurrentWorkspace(personal.id);
  await putDocument({ type: "page", title: "Mine" });
  await putDocument({ type: "page", title: "Theirs", workspace: work.id });

  // Switched while a page reads the list.
  const open = read();
  await settled(open, ["Mine"]);
  act(() => setCurrentWorkspace(work.id));
  expect(open.at(-1)).toEqual({ titles: [], fresh: false });
  await settled(open, ["Theirs"]);

  // Switched while nothing does.
  await leave();
  act(() => setCurrentWorkspace(personal.id));
  const next = read();
  await settled(next, ["Mine"]);
  expect(next.flatMap((s) => s.titles)).not.toContain("Theirs");
});

it("hands the list over whole when one page takes another's place", async () => {
  await putDocument({ type: "page", title: "Kept" });
  const first: Seen[] = [];
  const second: Seen[] = [];
  root = createRoot(document.createElement("div"));
  act(() => root!.render(<Reader key="first" seen={first} />));
  await settled(first, ["Kept"]);
  act(() => root!.render(<Reader key="second" seen={second} />));
  await settled(second, ["Kept"]);
  expect(second.every((s) => s.titles.join() === "Kept")).toBe(true);
});

/** What a link index gives, render by render: the Documents in it, what "Hidden" resolves to, and whether it is called fresh. */
type SeenIndex = { size: number; hidden: string; fresh: boolean };
function readIndex(): SeenIndex[] {
  const seen: SeenIndex[] = [];
  function IndexReader() {
    const index = useLinkIndex();
    seen.push({ size: index.byId.size, hidden: index.resolve("Hidden").kind, fresh: useLinkIndexFresh() });
    return null;
  }
  root = createRoot(document.createElement("div"));
  act(() => root!.render(<IndexReader />));
  return seen;
}
const indexed = (seen: SeenIndex[], last: SeenIndex) =>
  vi.waitFor(async () => {
    await wait(5);
    expect(seen.at(-1)).toEqual(last);
  });

it("never gives a link index that holds the Documents but not yet what Private locks, and keeps it over a gap", async () => {
  await setPrivatePassword("secret");
  await putDocument({ type: "page", title: "Hidden", folder: "Private" });
  await putDocument({ type: "page", title: "Open" });
  await lockPrivate();
  const size = (await allDocuments()).length;
  const first = readIndex();
  await indexed(first, { size, hidden: "locked", fresh: true });
  expect(first.filter((s) => s.size > 0 && s.hidden !== "locked")).toEqual([]);
  expect(first.filter((s) => s.fresh && s.hidden !== "locked")).toEqual([]);
  await leave();

  // Nothing written in between: a page that opens again builds nothing again.
  const before = linkIndexBuilds().full;
  await indexed(readIndex(), { size, hidden: "locked", fresh: true });
  expect(linkIndexBuilds().full).toBe(before);
});
