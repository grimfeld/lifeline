// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { initApps, TitleTaken, type Document, type DocumentTypeDef, type LinkIndex } from "@lifeline/core";
import { DocumentEditor } from "./DocumentEditor";
import type { MarkdownEditorProps } from "./MarkdownEditor";

/** The body's editor, stood in for: what it was last given, and every text it was. */
let body: MarkdownEditorProps;
let texts: string[] = [];
vi.mock("./MarkdownEditor", () => ({
  MarkdownEditor: (props: MarkdownEditorProps) => {
    body = props;
    texts.push(props.value);
    return null;
  },
}));

// The one read of the store the editor makes itself: there is none here.
vi.mock("@lifeline/core", async (original) => ({ ...(await original<typeof import("@lifeline/core")>()), useTagVocabulary: () => [] }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;

const def: DocumentTypeDef = { id: "thing", label: "Thing", titleRule: "name", body: "required", fields: [], builtIn: true };
initApps([{ id: "a", title: "A", types: [def], screens: [], cards: [], commands: [] }]);
/** One with a Field: only then is there a raw text to open. */
const withField: DocumentTypeDef = { ...def, fields: [{ key: "where", label: "Where", kind: "text" }] };
const index = { byId: new Map() } as unknown as LinkIndex;
const stored = { id: "d1", type: "thing", title: "Moor", body: "one", tags: [], folder: "", updatedAt: "0" } as unknown as Document;
/** The Document once a write has landed, here or elsewhere: each one stamps it. `{ ...stored }` is only a redraw. */
let stamp = 0;
const written = (change: Record<string, unknown> = {}) => ({ ...stored, ...change, updatedAt: String(++stamp) }) as Document;

/** A store that refuses, lands or keeps each write waiting, and says what it was given. */
let writes: Document[] = [];
let answer: () => Promise<unknown>;
const refuse = () => Promise.reject(new Error("The disk is full"));
const land = () => Promise.resolve();
const save = (next: Document) => {
  writes.push(next);
  return answer();
};
const taken = () => new TitleTaken("Fen", { ...stored, id: "d2" });
/** An answer given by hand. */
function held() {
  const settle = { land: () => {}, refuse: (_err?: Error) => {} };
  answer = () => new Promise<void>((yes, no) => Object.assign(settle, { land: yes, refuse: (err = new Error("The disk is full")) => no(err) }));
  return settle;
}

let root: Root | null = null;
const draw = (doc: Document = stored, removeFn?: () => Promise<unknown>, docType = def) =>
  act(async () => root!.render(<MemoryRouter><DocumentEditor bodyOnly={!removeFn} doc={doc} def={docType} index={index} save={save} remove={removeFn} onDeleted={() => {}} linksPanel={false} /></MemoryRouter>));
const wait = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
const type = (text: string) => act(async () => body.onChange(text));
async function rename(to: string) {
  const title = document.querySelector<HTMLInputElement>("[aria-label=Title]")!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(title, to);
    title.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => void title.dispatchEvent(new FocusEvent("focusout", { bubbles: true })));
}
async function remove() {
  await act(async () => void document.querySelector("[aria-label=More]")!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })));
  const del = [...document.querySelectorAll<HTMLElement>("[role=menuitem]")].find((el) => el.textContent!.includes("Delete"))!;
  await act(async () => del.click());
}
const leave = () => act(async () => root!.unmount());
const failing = () => !!body.notSaved;
const bodies = () => writes.map((w) => w.body);
function show(state: "visible" | "hidden") {
  Object.defineProperty(document, "visibilityState", { configurable: true, value: state });
  return act(async () => void document.dispatchEvent(new Event("visibilitychange")));
}

beforeEach(async () => {
  vi.useFakeTimers();
  writes = [];
  texts = [];
  answer = refuse;
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await draw();
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
  document.body.innerHTML = "";
});

describe("a save that fails is tried again by itself", () => {
  it("waits longer each time, up to a minute, and stops once it lands", async () => {
    await type("one two");
    await wait(500);
    expect(writes).toHaveLength(1);
    expect(failing()).toBe(true);
    let tries = 1;
    for (const seconds of [3, 6, 12, 24, 48, 60, 60]) {
      await wait(seconds * 1000 - 1);
      expect(writes, `not before ${seconds} s`).toHaveLength(tries);
      await wait(1);
      expect(writes, `at ${seconds} s`).toHaveLength(++tries);
      expect(failing()).toBe(true);
    }
    answer = land;
    await wait(60_000);
    expect(writes.at(-1)!.body).toBe("one two");
    expect(failing()).toBe(false);
    expect(vi.getTimerCount(), "nothing left to try").toBe(0);
  });

  it("starts from a short wait again after a save has landed", async () => {
    await type("a");
    await wait(500 + 3000 + 6000);
    answer = land;
    await wait(12_000);
    answer = refuse;
    await type("b");
    await wait(500);
    const before = writes.length;
    await wait(3000);
    expect(writes).toHaveLength(before + 1);
  });

  it("tries at once when the connection comes back, and when the page is shown again", async () => {
    await type("one two");
    await wait(500);
    await act(async () => void window.dispatchEvent(new Event("online")));
    expect(writes).toHaveLength(2);
    answer = land;
    await show("visible");
    expect(writes).toHaveLength(3);
    expect(failing()).toBe(false);
    await show("visible");
    await act(async () => void window.dispatchEvent(new Event("online")));
    expect(writes, "nothing unsaved: nothing to try").toHaveLength(3);
  });

  it("keeps the text being typed, and says the line once", async () => {
    await type("one two");
    await wait(500);
    const status = document.querySelector("[data-save-status]")!;
    const said = vi.fn();
    const seen = new MutationObserver(said);
    seen.observe(status, { childList: true, characterData: true, subtree: true });
    texts = [];
    await wait(3000 + 6000 + 12_000);
    expect(new Set(texts), "a retry never hands the editor another text").toEqual(new Set(["one two"]));
    expect(failing()).toBe(true);
    expect(said, "a screen reader isn't told of each try").not.toHaveBeenCalled();
    seen.disconnect();
  });
});

describe("what a retry writes", () => {
  it("is the newest text, over what the Document holds by then", async () => {
    await type("one two");
    await wait(500);
    await draw(written({ mood: "calm" }));
    await type("one two three");
    await wait(500);
    answer = land;
    await wait(6000);
    expect(writes.at(-1)).toMatchObject({ body: "one two three", mood: "calm" });
  });

  it("never goes out while another save is on its way: it waits for that one", async () => {
    await type("one two");
    await wait(500);
    const first = held();
    await wait(3000);
    expect(writes).toHaveLength(2);
    await type("one two three");
    await wait(500);
    await act(async () => void window.dispatchEvent(new Event("online")));
    await act(async () => body.notSaved!.onTryNow());
    expect(writes, "one at a time").toHaveLength(2);
    answer = land;
    await act(async () => first.refuse());
    expect(bodies()).toEqual(["one two", "one two", "one two three"]);
    await wait(120_000);
    expect(writes, "the older text is never written again").toHaveLength(3);
  });

  it("builds on the save before it, when the store hasn't shown that one yet", async () => {
    const first = held();
    await draw(stored, land);
    await type("one two");
    await wait(500);
    await rename("Fen");
    // Another live query can render the Document afresh, still as it was before the save.
    await draw({ ...stored }, land);
    answer = land;
    await act(async () => first.land());
    expect(writes.at(-1), "the title's save doesn't put the old body back").toMatchObject({ title: "Fen", body: "one two" });
  });

  it("never writes over a change made elsewhere since the last save", async () => {
    answer = land;
    await type("one two");
    await wait(500);
    await draw(written({ body: "one two", mood: "calm" }));
    await draw(written({ mood: "calm" }));
    await draw(stored, land);
    await rename("Fen");
    expect(writes.at(-1), "put back elsewhere: that is what the Document holds").toMatchObject({ title: "Fen", body: "one" });
  });

  it("never writes over a change made elsewhere while a save was on its way", async () => {
    const first = held();
    await draw(stored, land);
    await type("one two");
    await wait(500);
    await draw(written({ body: "from the phone" }), land);
    await rename("Fen");
    answer = land;
    await act(async () => first.land());
    expect(writes.at(-1)).toMatchObject({ title: "Fen", body: "from the phone" });
  });

  it("never writes over a change made elsewhere after a save that failed", async () => {
    answer = land;
    await draw(stored, land);
    await type("one two");
    await wait(500);
    const second = held();
    await rename("Fen");
    await draw(written({ body: "one two" }), land);
    await act(async () => second.refuse());
    await draw(written(), land);
    answer = land;
    await wait(3000);
    expect(writes.at(-1)).toMatchObject({ title: "Fen", body: "one" });
  });

  it("never builds on a save in between, which the store shows before the last one", async () => {
    const first = held();
    await draw(stored, land);
    await type("one two");
    await wait(500);
    await type("one two three");
    await wait(500);
    const second = held();
    await act(async () => first.land());
    await rename("Fen");
    await draw(written({ body: "one two" }), land);
    answer = land;
    await act(async () => second.land());
    expect(writes.at(-1)).toMatchObject({ title: "Fen", body: "one two three" });
  });

  it("keeps a rename that landed, when a save after it fails before the store shows it", async () => {
    answer = land;
    await draw(stored, land);
    await rename("Fen");
    answer = refuse;
    await type("one two");
    await wait(500);
    answer = land;
    await wait(3000);
    expect(writes.at(-1)).toMatchObject({ title: "Fen", body: "one two" });
  });

  it("lets a rename be typed back before the store shows it", async () => {
    answer = land;
    await draw(stored, land);
    await rename("Fen");
    await rename("Moor");
    expect(writes.map((w) => w.title)).toEqual(["Fen", "Moor"]);
  });

  it("never applies a rename typed back meanwhile", async () => {
    await draw(stored, land);
    await rename("Fen");
    expect(failing()).toBe(true);
    await rename("Moor");
    answer = land;
    await wait(60_000);
    expect(writes.at(-1)!.title).toBe("Moor");
  });

  it("is what raw text mode opens on, and keeps", async () => {
    await draw(stored, land, withField);
    await type("one two");
    await wait(500);
    await act(async () => document.querySelector<HTMLElement>("[aria-label='Raw text']")!.click());
    expect(document.querySelector<HTMLTextAreaElement>("[aria-label='Document text']")!.value).toContain("one two");
    answer = land;
    await act(async () => [...document.querySelectorAll("button")].find((b) => b.textContent === "Apply")!.click());
    expect(writes.at(-1)!.body).toBe("one two");
  });

  it("never writes over a change made elsewhere to a value typed and typed back here", async () => {
    answer = land;
    await draw(stored, land);
    await rename("Fen");
    await rename("Moor");
    await draw(written(), land);
    await draw(written({ title: "Fen" }), land);
    await type("one two");
    await wait(500);
    expect(writes.at(-1)).toMatchObject({ title: "Fen", body: "one two" });
  });

  it("keeps a value typed back when the store still shows the one in between", async () => {
    answer = land;
    await draw(stored, land);
    await rename("Fen");
    const back = held();
    await rename("Moor");
    await type("one two");
    await wait(500);
    await draw(written({ title: "Fen" }), land);
    answer = land;
    await act(async () => back.land());
    expect(writes.at(-1)).toMatchObject({ title: "Moor", body: "one two" });
  });

  it("keeps a value typed back through a redraw from before either write", async () => {
    answer = land;
    await draw(stored, land);
    await rename("Fen");
    const back = held();
    await rename("Moor");
    await draw({ ...stored }, land);
    await draw(written({ title: "Fen" }), land);
    await type("one two");
    await wait(500);
    answer = land;
    await act(async () => back.land());
    expect(writes.at(-1)).toMatchObject({ title: "Moor", body: "one two" });
  });

  it("keeps words typed back through such a redraw, once both have landed", async () => {
    answer = land;
    await draw(stored, land);
    await type("one two");
    await wait(500);
    await type("one");
    await wait(500);
    await draw({ ...stored }, land);
    await draw(written({ body: "one two" }), land);
    await rename("Fen");
    expect(writes.at(-1)).toMatchObject({ title: "Fen", body: "one" });
  });

  it("lets raw text clear a Field whose save is failing", async () => {
    await draw(stored, land, withField);
    const apply = async (text: string) => {
      await act(async () => document.querySelector<HTMLElement>("[aria-label='Raw text']")!.click());
      const area = document.querySelector<HTMLTextAreaElement>("[aria-label='Document text']")!;
      await act(async () => {
        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(area, text);
        area.dispatchEvent(new Event("input", { bubbles: true }));
      });
      await act(async () => [...document.querySelectorAll("button")].find((b) => b.textContent === "Apply")!.click());
    };
    await apply("---\nwhere: moor\n---\none");
    expect(writes.at(-1)!.where).toBe("moor");
    answer = land;
    await apply("one");
    expect(writes.at(-1)!.where ?? null).toBeNull();
  });

  it("leaves a title another Document has alone: never tried again", async () => {
    await draw(stored, land);
    answer = () => Promise.reject(taken());
    await rename("Fen");
    expect(writes).toHaveLength(1);
    await wait(300_000);
    expect(writes).toHaveLength(1);
  });
});

describe("a title clash that carried words too", () => {
  /** Words typed and a rename in one save, refused for its title. */
  async function clash() {
    const first = held();
    await draw(stored, land);
    await type("one two");
    await rename("Fen");
    return first;
  }

  it("shows the line, then saves the words without the title", async () => {
    const first = await clash();
    await act(async () => first.refuse(taken()));
    expect(failing()).toBe(true);
    answer = land;
    await wait(500);
    expect(writes.at(-1)).toMatchObject({ title: "Moor", body: "one two" });
    expect(failing()).toBe(false);
  });

  it("saves them after leaving as well, and leaves no timer behind", async () => {
    const first = await clash();
    await leave();
    answer = land;
    await act(async () => first.refuse(taken()));
    expect(writes.at(-1)).toMatchObject({ title: "Moor", body: "one two" });
    expect(vi.getTimerCount()).toBe(0);
  });

  it("leaves no timer behind when more was typed meanwhile", async () => {
    const first = await clash();
    await type("one two three");
    await act(async () => first.refuse(taken()));
    answer = land;
    await leave();
    expect(bodies().at(-1)).toBe("one two three");
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("leaving while a save fails", () => {
  it("tries one last time and leaves no timer behind", async () => {
    await type("one two");
    await wait(500);
    await leave();
    expect(writes).toHaveLength(2);
    expect(vi.getTimerCount()).toBe(0);
    await wait(300_000);
    await act(async () => void window.dispatchEvent(new Event("online")));
    expect(writes).toHaveLength(2);
  });

  it("still tries that last time when a retry was on its way and fails", async () => {
    await type("one two");
    await wait(500);
    const retry = held();
    await wait(3000);
    await leave();
    expect(writes).toHaveLength(2);
    answer = land;
    await act(async () => retry.refuse());
    expect(bodies()).toEqual(["one two", "one two", "one two"]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("writes what is waiting as the page is hidden, and asks before it is closed on unsaved words", async () => {
    const asksToStay = () => !window.dispatchEvent(new Event("beforeunload", { cancelable: true }));
    expect(asksToStay()).toBe(false);
    await type("one two");
    await show("hidden");
    expect(writes).toHaveLength(1);
    expect(asksToStay()).toBe(true);
    answer = land;
    await show("visible");
    expect(asksToStay()).toBe(false);
  });

  it("waits for the save on its way, then writes what was typed since", async () => {
    const first = held();
    await type("one two");
    await wait(500);
    await type("one two three");
    await leave();
    expect(bodies(), "one at a time").toEqual(["one two"]);
    answer = land;
    await act(async () => first.land());
    expect(bodies()).toEqual(["one two", "one two three"]);
  });

  it("keeps saving when deleting it fails", async () => {
    await draw(stored, refuse);
    await remove();
    answer = land;
    await type("one two");
    await wait(500);
    expect(bodies()).toEqual(["one two"]);
  });

  it("deletes only once the save on its way is done", async () => {
    const first = held();
    const deleted = vi.fn(land);
    await draw(stored, deleted);
    await type("one two");
    await wait(500);
    await remove();
    expect(deleted).not.toHaveBeenCalled();
    await act(async () => first.land());
    expect(deleted).toHaveBeenCalledOnce();
  });

  it("never brings back a Document deleted meanwhile", async () => {
    await draw(stored, land);
    await type("one two");
    await wait(500);
    await remove();
    const before = writes.length;
    answer = land;
    await wait(300_000);
    await leave();
    expect(writes).toHaveLength(before);
  });
});
