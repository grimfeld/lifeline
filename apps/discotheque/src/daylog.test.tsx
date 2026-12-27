// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { expect, it } from "vitest";
import { putDocument } from "@lifeline/core";
import { peekTests, show, until } from "@lifeline/parts/testing";
import { discothequeApp } from "./index";
import { discothequeDaylog } from "./daylog";

peekTests([discothequeApp]);

const DAY = "2026-03-10";

function Lines() {
  const items = discothequeDaylog.useItems(DAY);
  return (
    <ul>
      {items.map((it) => (
        <li key={it.key}>
          <a href={it.href}>{`${it.kind} ${it.title}`}</a>
        </li>
      ))}
    </ul>
  );
}

const links = () => [...document.querySelectorAll("a")].map((a) => [a.textContent, a.getAttribute("href")]);

it("a work's line and its Parts line in the Daylog open that work's page", async () => {
  const { id } = await putDocument({ type: "music", title: "Stamped", body: "", startedOn: DAY, addedOn: "2026-01-01" });
  const run = await putDocument({ type: "music", title: "Run", body: "", addedOn: "2026-01-01" });
  await putDocument({ type: "discotheque_part", title: "", body: "", work: run.id, number: 1, readOn: DAY });
  await show(<Lines />);
  expect(await until(() => links().length === 2)).toBe(true);
  expect(links().map(([, href]) => href).sort()).toEqual([`/app/discotheque/works/${id}`, `/app/discotheque/works/${run.id}`].sort());
});
