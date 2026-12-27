// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { expect, it } from "vitest";
import { putDocument } from "@lifeline/core";
import { peekTests, show, until } from "@lifeline/parts/testing";
import { libraryApp } from "./index";
import { libraryDaylog } from "./daylog";

peekTests([libraryApp]);

const DAY = "2026-03-10";

function Lines() {
  const items = libraryDaylog.useItems(DAY);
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
  const { id } = await putDocument({ type: "book", title: "Stamped", body: "", startedOn: DAY, addedOn: "2026-01-01" });
  const run = await putDocument({ type: "book", title: "Run", body: "", addedOn: "2026-01-01" });
  await putDocument({ type: "library_part", title: "", body: "", work: run.id, number: 1, readOn: DAY });
  await show(<Lines />);
  expect(await until(() => links().length === 2)).toBe(true);
  expect(links().map(([, href]) => href).sort()).toEqual([`/app/library/works/${id}`, `/app/library/works/${run.id}`].sort());
});
