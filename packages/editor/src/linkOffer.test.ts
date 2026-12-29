import { describe, expect, it } from "vitest";
import type { Document, DocumentTypeDef } from "@lifeline/core";
import { linkOffer } from "./linkOffer";

const type = (id: string, more: Partial<DocumentTypeDef> = {}): DocumentTypeDef => ({ id, label: id, titleRule: "name", body: "optional", fields: [], builtIn: true, linkable: true, ...more });
const intake = (key: string, title: string, links?: boolean) => ({ key, title, links });

const thought = type("thought", { label: "Thoughts" });
const person = type("contacts_person", { label: "People", singular: "Person" });
const place = type("atlas_place", { label: "Places", createNamed: async () => ({}) as Document });
const recipe = type("recipe", { label: "Recipes", builtIn: false });

/** What opening a link with no page offers (#907): Thought first, then Person, Place and the user's own types. */
describe("linkOffer", () => {
  it("offers Thought first, then a Person through its Intake, a Place through its App, and the user's own types", () => {
    const offer = linkOffer({
      types: [recipe, place, person, thought],
      intakes: [intake("tasks/task", "Task"), intake("contacts/person", "Person", true), intake("commonplace/quote", "Quote")],
    });
    expect(offer.map((e) => [e.kind, e.title])).toEqual([
      ["make", "Thought"],
      ["intake", "Person"],
      ["named", "Place"],
      ["make", "Recipe"],
    ]);
  });

  it("names the Intake and the types each choice makes through", () => {
    const offer = linkOffer({ types: [recipe, place, thought], intakes: [intake("contacts/person", "Person", true)] });
    expect(offer[0]).toMatchObject({ kind: "make", typeId: "thought" });
    expect(offer[1]).toMatchObject({ kind: "intake", intake: { key: "contacts/person" } });
    expect(offer[2]).toMatchObject({ kind: "named", typeId: "atlas_place" });
    expect(offer[3]).toMatchObject({ kind: "make", typeId: "recipe" });
    expect(new Set(offer.map((e) => e.key)).size).toBe(offer.length);
  });

  it("leaves out what a link could never lead to: internal types and the user's types no link resolves to", () => {
    const offer = linkOffer({
      types: [thought, type("secret", { builtIn: false, internal: true }), type("log", { builtIn: false, linkable: false }), type("hidden_place", { internal: true, createNamed: place.createNamed })],
      intakes: [],
    });
    expect(offer.map((e) => e.title)).toEqual(["Thought"]);
  });

  it("offers no Thought when no App keeps Thoughts", () => {
    expect(linkOffer({ types: [recipe], intakes: [] }).map((e) => e.title)).toEqual(["Recipe"]);
  });
});
