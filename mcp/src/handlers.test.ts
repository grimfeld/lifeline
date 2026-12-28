import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Document, DocumentTypeDef, MacroRecord, OwnedCommand } from "@lifeline/core";

// Core's store is stood in for: these tests are about what the handlers do
// before they write, not about the store itself.
const types = new Map<string, DocumentTypeDef>();
const docs = new Map<string, Document>();
const macros: MacroRecord[] = [];
const commands: OwnedCommand[] = [];
const agendaItems: import("@lifeline/core").TimedItem[] = [];
const schedulables: Pick<import("@lifeline/core").SchedulableProvider, "appId" | "complete">[] = [];
const core = vi.hoisted(() => ({
  saveMacro: vi.fn(),
  createDocument: vi.fn(),
  moveDocument: vi.fn(),
  renameDocument: vi.fn(),
  patchDocument: vi.fn(),
  reschedule: vi.fn(),
}));

vi.mock("@lifeline/core", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@lifeline/core")>();
  return {
    ...actual,
    ...core,
    allWorkspaces: async () => [],
    surfaceItemsIn: async () => ({ items: [], pool: [] }),
    setCurrentWorkspace: () => undefined,
    documentTypeSync: (id: string) => types.get(id),
    getDocument: async (id: string) => docs.get(id),
    allDocuments: async () => [...docs.values()],
    allMacros: async () => macros,
    allCommands: () => commands,
    schedulableProviders: () => schedulables,
    timedProviders: () => [{ appId: "calendar", useItems: () => [], reschedule: core.reschedule, itemsIn: async () => agendaItems }],
  };
});

const { runTool, ToolError } = await import("./handlers");

const journal: DocumentTypeDef = {
  id: "journal_entry",
  label: "Journal entries",
  builtIn: false,
  titleRule: "name",
  body: "required",
  fields: [{ key: "mood", label: "Mood", kind: "number" }],
};

beforeEach(() => {
  types.clear();
  docs.clear();
  for (const fn of Object.values(core)) fn.mockReset().mockResolvedValue(undefined);
  core.createDocument.mockImplementation(async (input: { type: string; title: string; folder: string }) => ({ id: "new", ...input }));
});

describe("create_document", () => {
  it("refuses a type whose default folder is Private without writing anything", async () => {
    types.set("diary", { ...journal, id: "diary", label: "Diary entries", folder: "Private/Diary" });
    await expect(runTool("create_document", { type: "diary", title: "Today" })).rejects.toBeInstanceOf(ToolError);
    expect(core.createDocument).not.toHaveBeenCalled();
  });

  it("refuses an explicit Private folder without writing anything", async () => {
    types.set(journal.id, journal);
    await expect(runTool("create_document", { type: journal.id, title: "x", folder: "Private/sub" })).rejects.toThrow(/Private/);
    expect(core.createDocument).not.toHaveBeenCalled();
  });

  it("creates in the type's default folder otherwise", async () => {
    types.set(journal.id, { ...journal, folder: "Journal" });
    await runTool("create_document", { type: journal.id, title: "Today" });
    expect(core.createDocument).toHaveBeenCalledWith(expect.objectContaining({ folder: "Journal", title: "Today" }));
  });
});

describe("update_document", () => {
  beforeEach(() => {
    types.set(journal.id, journal);
    docs.set("d1", { id: "d1", type: journal.id, title: "Old", folder: "A", tags: [], createdAt: "", updatedAt: "" } as unknown as Document);
  });

  it("writes nothing when a field is invalid, even alongside a move and a rename", async () => {
    await expect(runTool("update_document", { id: "d1", folder: "B", title: "New", fields: { nope: 1 } })).rejects.toBeInstanceOf(ToolError);
    expect(core.moveDocument).not.toHaveBeenCalled();
    expect(core.renameDocument).not.toHaveBeenCalled();
    expect(core.patchDocument).not.toHaveBeenCalled();
  });

  it("writes nothing when the body is refused", async () => {
    types.set(journal.id, { ...journal, body: "none" });
    await expect(runTool("update_document", { id: "d1", folder: "B", body: "text" })).rejects.toThrow(/no body/);
    expect(core.moveDocument).not.toHaveBeenCalled();
  });

  it("writes nothing when a derived title is renamed", async () => {
    types.set(journal.id, { ...journal, titleRule: "derived" });
    await expect(runTool("update_document", { id: "d1", folder: "B", title: "New" })).rejects.toThrow(/title/);
    expect(core.moveDocument).not.toHaveBeenCalled();
  });

  it("writes nothing when the new title clashes in the target folder", async () => {
    docs.set("d2", { id: "d2", type: journal.id, title: "New", folder: "B", tags: [], createdAt: "", updatedAt: "" } as unknown as Document);
    await expect(runTool("update_document", { id: "d1", folder: "B", title: "New" })).rejects.toThrow(/already exists/);
    expect(core.moveDocument).not.toHaveBeenCalled();
  });

  it("applies move, rename and fields once all are valid", async () => {
    const result = (await runTool("update_document", { id: "d1", folder: "B", title: "New", fields: { mood: 3 } })) as { message: string };
    expect(core.moveDocument).toHaveBeenCalled();
    expect(core.renameDocument).toHaveBeenCalled();
    expect(core.patchDocument).toHaveBeenCalledWith("d1", { mood: 3 });
    expect(result.message).toBe("Updated folder, title, mood");
  });
});

describe("complete_item", () => {
  it("hands the App's refusal back to Claude, as its own mistake to read", async () => {
    schedulables.splice(0, schedulables.length, {
      appId: "tasks",
      complete: async () => {
        throw new Error("A day still to come can't be picked.");
      },
    });
    const done = runTool("complete_item", { appId: "tasks", itemId: "t1", on: "2099-01-01" });
    await expect(done).rejects.toBeInstanceOf(ToolError);
    await expect(done).rejects.toThrow("A day still to come can't be picked.");
  });

  it("completes through the App on the day asked", async () => {
    const complete = vi.fn().mockResolvedValue(undefined);
    schedulables.splice(0, schedulables.length, { appId: "tasks", complete });
    await expect(runTool("complete_item", { appId: "tasks", itemId: "t1", on: "2026-01-02" })).resolves.toEqual({ message: "Completed tasks/t1 on 2026-01-02" });
    expect(complete).toHaveBeenCalledWith("t1", "2026-01-02");
  });
});

describe("reschedule_timed", () => {
  it("passes an end day through, so an Event can be moved to run overnight", async () => {
    await runTool("reschedule_timed", { appId: "calendar", itemId: "e1", date: "2026-08-10", start: "22:00", endDate: "2026-08-11", end: "06:00" });
    expect(core.reschedule).toHaveBeenCalledWith("e1", { date: "2026-08-10", start: "22:00", endDate: "2026-08-11", end: "06:00" });
  });

  it("ends on the start day when no end day is given", async () => {
    await runTool("reschedule_timed", { appId: "calendar", itemId: "e1", date: "2026-08-10", start: "09:00", end: "10:00" });
    expect(core.reschedule).toHaveBeenCalledWith("e1", { date: "2026-08-10", start: "09:00", endDate: "2026-08-10", end: "10:00" });
  });

  it("refuses an end that isn't after the start, by the shared rule, without writing", async () => {
    await expect(runTool("reschedule_timed", { appId: "calendar", itemId: "e1", date: "2026-08-10", start: "09:00", end: "09:00" })).rejects.toBeInstanceOf(ToolError);
    await expect(runTool("reschedule_timed", { appId: "calendar", itemId: "e1", date: "2026-08-10", start: "22:00", end: "06:00" })).rejects.toThrow(/after/);
    await expect(runTool("reschedule_timed", { appId: "calendar", itemId: "e1", date: "2026-08-11", start: "09:00", endDate: "2026-08-10", end: "17:00" })).rejects.toThrow(/after/);
    expect(core.reschedule).not.toHaveBeenCalled();
  });
});

describe("Macros", () => {
  const added: string[] = [];
  const add: OwnedCommand = {
    appId: "tasks",
    id: "add",
    title: "Add task",
    args: [{ key: "title", label: "Title", kind: "text", required: true }],
    invoke: async ({ title }) => {
      if (title === "dup") throw new Error("Already on the list");
      added.push(String(title));
      return { message: `Added “${title}”`, id: `t-${title}` };
    },
  };
  const rec = (id: string, name: string, steps: MacroRecord["steps"]): MacroRecord => ({ id, name, steps, sort: macros.length, updatedAt: "", deleted: 0 });

  beforeEach(() => {
    added.length = 0;
    macros.length = 0;
    commands.length = 0;
    commands.push(add);
    core.saveMacro.mockImplementation(async (m: MacroRecord) => ({ ...m, id: m.id ?? "new" }));
  });

  it("runs a headless Macro's tool with its asked arguments, returning each step's report", async () => {
    macros.push(rec("m1", "Two tasks", [
      { command: "tasks/add", args: { title: { from: "asked" } } },
      { command: "tasks/add", args: { title: { from: "fixed", value: "dup" } }, skipIfRefused: true },
      { command: "tasks/add", args: { title: { from: "fixed", value: "last" } } },
    ]));
    const result = (await runTool("macro_two_tasks", { s1_title: "call mum" })) as { message: string; report: { steps: unknown[] } };
    expect(added).toEqual(["call mum", "last"]);
    expect(result.report.steps).toEqual([
      { title: "Add task", status: "done", message: "Added “call mum”", id: "t-call mum" },
      { title: "Add task", status: "skipped", reason: "Already on the list" },
      { title: "Add task", status: "done", message: "Added “last”", id: "t-last" },
    ]);
    expect(result.message).toContain("skipped, Already on the list");
  });

  it("reports where a refused step stopped the Macro", async () => {
    macros.push(rec("m1", "Stops", [
      { command: "tasks/add", args: { title: { from: "fixed", value: "dup" } } },
      { command: "tasks/add", args: { title: { from: "fixed", value: "never" } } },
    ]));
    const result = (await runTool("macro_stops", {})) as { report: { steps: { status: string }[] } };
    expect(result.report.steps.map((s) => s.status)).toEqual(["stopped", "not-reached"]);
    expect(added).toEqual([]);
  });

  it("refuses to run a broken Macro, running nothing", async () => {
    macros.push(rec("m1", "Broken", [
      { command: "tasks/add", args: { title: { from: "fixed", value: "first" } } },
      { command: "tasks/add", args: { nope: { from: "fixed", value: 1 }, title: { from: "fixed", value: "x" } } },
    ]));
    await expect(runTool("macro_broken", {})).rejects.toThrow(/takes no “nope”/);
    expect(added).toEqual([]);
  });

  it("lists Macros with their steps, state and tool", async () => {
    macros.push(rec("m1", "Fine", [{ command: "tasks/add", args: { title: { from: "asked" } } }]), rec("m2", "Gone", [{ command: "old/thing", args: {} }]));
    const list = (await runTool("list_macros", {})) as { macros: { id: string; tool?: string; broken?: string[]; steps: unknown[] }[]; commands?: unknown };
    expect(list.macros[0]).toMatchObject({ id: "m1", name: "Fine", tool: "macro_fine", steps: macros[0]!.steps });
    expect(list.macros[0]!.broken).toBeUndefined();
    expect(list.macros[1]!.broken).toEqual([expect.stringMatching(/no longer exists/)]);
    expect(list.macros[1]!.tool).toBeUndefined();
    expect(list.commands).toBeUndefined();
    const withCommands = (await runTool("list_macros", { commands: true })) as { commands: unknown[] };
    expect(withCommands.commands).toEqual([expect.objectContaining({ command: "tasks/add", title: "Add task", headless: true })]);
  });

  it("lists a Macro that takes another as a step as broken for that, as the app does", async () => {
    macros.push(rec("m1", "Fine", [{ command: "tasks/add", args: { title: { from: "asked" } } }]), rec("m2", "Nested", [{ command: "macros/m1", args: {} }]));
    const list = (await runTool("list_macros", {})) as { macros: { id: string; broken?: string[] }[] };
    expect(list.macros[1]!.broken).toEqual(["Step 1: “Fine” is a Macro, and a Macro cannot be a step"]);
  });

  it("creates a Macro that passes the check, and refuses a broken one without saving", async () => {
    await expect(runTool("create_macro", { name: "Bad", steps: [{ command: "tasks/add", args: {} }] })).rejects.toThrow(/Title is required/);
    await expect(runTool("create_macro", { name: "Nested", steps: [{ command: "macros/m1", args: {} }] })).rejects.toBeInstanceOf(ToolError);
    expect(core.saveMacro).not.toHaveBeenCalled();
    const steps = [{ command: "tasks/add", args: { title: { from: "asked" } } }];
    const made = (await runTool("create_macro", { name: " Plan ", steps })) as { id: string; message: string };
    expect(core.saveMacro).toHaveBeenCalledWith({ name: "Plan", steps });
    expect(made.id).toBe("new");
  });

  it("refuses a Macro as a step, by the check's own reason", async () => {
    macros.push(rec("m1", "Fine", [{ command: "tasks/add", args: { title: { from: "asked" } } }]));
    await expect(runTool("create_macro", { name: "Nested", steps: [{ command: "macros/m1", args: {} }] })).rejects.toThrow(/cannot be a step/);
  });

  it("updates a Macro's name or steps, keeping the rest, and refuses a broken result", async () => {
    macros.push({ ...rec("m1", "Old", [{ command: "tasks/add", args: { title: { from: "asked" } } }]), builtin: "morning" });
    await expect(runTool("update_macro", { id: "m1", steps: [{ command: "tasks/add", args: {} }] })).rejects.toBeInstanceOf(ToolError);
    await expect(runTool("update_macro", { id: "nope", name: "X" })).rejects.toThrow(/No Macro/);
    expect(core.saveMacro).not.toHaveBeenCalled();
    await runTool("update_macro", { id: "m1", name: "New" });
    expect(core.saveMacro).toHaveBeenCalledWith(expect.objectContaining({ id: "m1", name: "New", builtin: "morning", steps: macros[0]!.steps, sort: 0 }));
  });
});

describe("get_document", () => {
  const doc = (id: string, type: string, folder = "") =>
    ({ id, type, title: id, folder, tags: [], createdAt: "", updatedAt: "" }) as unknown as Document;

  it("merges a type's own description under detail", async () => {
    types.set("board", { ...journal, id: "board", describe: async (d) => ({ lanes: [`of ${d.id}`] }) });
    docs.set("b1", doc("b1", "board"));
    expect(await runTool("get_document", { id: "b1" })).toMatchObject({ id: "b1", detail: { lanes: ["of b1"] } });
  });

  it("answers as before for a type without one", async () => {
    types.set(journal.id, journal);
    docs.set("j1", doc("j1", journal.id));
    const got = (await runTool("get_document", { id: "j1" })) as Record<string, unknown>;
    expect(got.id).toBe("j1");
    expect("detail" in got).toBe(false);
  });

  it("answers for an internal Document as the Document that owns it", async () => {
    types.set("board", { ...journal, id: "board", describe: async () => ({ lanes: 2 }) });
    types.set("lane", { ...journal, id: "lane", internal: true, owner: async () => docs.get("b1") });
    docs.set("b1", doc("b1", "board"));
    docs.set("l1", doc("l1", "lane"));
    expect(await runTool("get_document", { id: "l1" })).toMatchObject({ id: "b1", type: "board", detail: { lanes: 2 } });
  });

  it("still refuses an internal Document whose type names no owner", async () => {
    types.set("version", { ...journal, id: "version", internal: true });
    docs.set("v1", doc("v1", "version"));
    await expect(runTool("get_document", { id: "v1" })).rejects.toThrow(/No Document v1/);
  });

  it("refuses an owner kept in the Private folder", async () => {
    types.set("board", journal);
    types.set("lane", { ...journal, id: "lane", internal: true, owner: async () => docs.get("b1") });
    docs.set("b1", doc("b1", "board", "Private"));
    docs.set("l1", doc("l1", "lane"));
    await expect(runTool("get_document", { id: "l1" })).rejects.toThrow(/No Document l1/);
  });
});

describe("agenda", () => {
  const item = (over: Partial<import("@lifeline/core").TimedItem>) => ({ key: "k", appId: "calendar", itemId: "i", title: "t", date: "2026-03-04", start: null, end: null, ...over });

  it("calls an Occasion marker an occasion, a Deadline marker a deadline, and the rest events", async () => {
    agendaItems.length = 0;
    agendaItems.push(
      item({ itemId: "a", title: "🎂 Anne · 65", marker: true, occasion: true }),
      item({ itemId: "b", title: "⚑ Ship", marker: true }),
      item({ itemId: "c", title: "Lunch", start: "12:00", end: "13:00" }),
    );
    const out = (await runTool("agenda", { start: "2026-03-04", end: "2026-03-04" })) as { days: Record<string, { kind: string; title: string }[]> };
    expect((out.days["2026-03-04"] ?? []).map((r) => [r.title, r.kind])).toEqual(expect.arrayContaining([["🎂 Anne · 65", "occasion"], ["⚑ Ship", "deadline"], ["Lunch", "event"]]));
    agendaItems.length = 0;
  });
});
