// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { initApps, putDocument, type DocumentTypeDef } from "@lifeline/core";
import { TemplateSelect } from "@lifeline/editor";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const type = (id: string): DocumentTypeDef => ({ id, label: id, titleRule: "name", body: "optional", fields: [], builtIn: true });
initApps([{ id: "a", title: "A", types: [type("recipe"), type("template")], screens: [], cards: [], commands: [] }]);

/** The Templates it chose, from mount until it has settled. */
async function chosen(): Promise<string[]> {
  const onChange = vi.fn<(id: string) => void>();
  const root = createRoot(document.createElement("div"));
  await act(async () => root.render(<TemplateSelect type="recipe" value="" onChange={onChange} />));
  await vi.waitFor(async () => {
    await act(() => new Promise<void>((r) => setTimeout(r, 20)));
    expect(onChange).toHaveBeenCalled();
  });
  act(() => root.unmount());
  return onChange.mock.calls.map(([id]) => id);
}

it("never picks a default Template that changed while nothing was reading the store", async () => {
  await putDocument({ id: "old", type: "template", title: "Plain", forType: "recipe" });
  expect(await chosen()).toEqual(["old"]);
  // The type's own name makes this one the default (another device's, say).
  await putDocument({ id: "new", type: "template", title: "recipe", forType: "recipe" });
  expect(await chosen()).toEqual(["new"]);
});
