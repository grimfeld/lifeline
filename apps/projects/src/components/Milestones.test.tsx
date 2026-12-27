// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { expect, it } from "vitest";
import { getDocument, putDocument } from "@lifeline/core";
import { click, control, fill, has, peekTests, pickDay, show, stored, until } from "@lifeline/parts/testing";
import { projectsApp } from "../index";
import { useMilestones, useProjects } from "../data/repo";
import { Milestones } from "./Milestones";

peekTests([projectsApp]);

function Live() {
  const [project] = useProjects();
  const milestones = useMilestones();
  return project ? <Milestones project={project} milestones={milestones} tasks={[]} /> : <p>…</p>;
}

/** A Project with one Milestone, its edit dialog open. */
async function editing(reachedOn: string | null): Promise<string> {
  const project = await putDocument({ type: "project", title: "Bathroom", body: "", stage: "active" });
  const m = await putDocument({ type: "project_milestone", title: "Demolition", body: "", project: project.id, reachedOn });
  await show(<Live />);
  expect(await until(() => has("Milestone options", "button"))).toBe(true);
  await click(control("Milestone options", "button"));
  await click(control("Edit", "menuitem"));
  return m.id;
}

it("a reached Milestone's edit dialog shows its Reached day and saves another", async () => {
  const id = await editing("2026-03-09");
  await pickDay("Reached", "2026-03-03");
  await fill("Name", "Strip out");
  await click(control("Save", "button"));
  expect([await stored(id, "reachedOn"), (await getDocument(id))?.title]).toEqual(["2026-03-03", "Strip out"]);
});

it("an unreached Milestone's edit dialog shows no Reached day and saves a new name", async () => {
  const id = await editing(null);
  expect([has("Name"), has(/^Reached/)]).toEqual([true, false]);
  await fill("Name", "Strip out");
  await click(control("Save", "button"));
  expect([await stored(id, "reachedOn"), (await getDocument(id))?.title]).toEqual([null, "Strip out"]);
});
