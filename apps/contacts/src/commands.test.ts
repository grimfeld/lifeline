import { describe, expect, it } from "vitest";
import { commandDefaultFilter } from "@lifeline/ui";
import { contactsCommands } from "./commands";
import { EXCHANGE_KINDS } from "./domain/exchanges";

/** The Log exchange Command reaches a talk in person (ADR 0138). */
const logExchange = contactsCommands.find((c) => c.id === "people.exchange-add")!;

describe("Log an exchange…", () => {
  it.each(["met", "ran into", "chatted", "saw", "in person", "face to face"])("is found by %s", (search) => {
    expect(commandDefaultFilter(logExchange.title, search, logExchange.keywords)).toBeGreaterThan(0);
  });

  it("hints at every kind, In person among them", () => {
    const hint = logExchange.args?.find((a) => a.key === "kind")?.hint;
    expect(hint).toBe("call (the default), video, message, letter or inPerson.");
    for (const k of EXCHANGE_KINDS) expect(hint).toContain(k.value);
  });
});
