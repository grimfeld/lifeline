// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { expect, it } from "vitest";
import { putDocument } from "@lifeline/core";
import { peekTests, show, until } from "@lifeline/parts/testing";
import { cinemaApp } from "./index";
import { cinemaDaylog } from "./daylog";

peekTests([cinemaApp]);

const DAY = "2026-03-10";

function Lines() {
  const items = cinemaDaylog.useItems(DAY);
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
  const { id } = await putDocument({ type: "movie", title: "Stamped", body: "", startedOn: DAY, addedOn: "2026-01-01" });
  const run = await putDocument({ type: "series", title: "Run", body: "", addedOn: "2026-01-01" });
  await putDocument({ type: "cinema_part", title: "", body: "", work: run.id, number: 1, readOn: DAY });
  await show(<Lines />);
  expect(await until(() => links().length === 2)).toBe(true);
  expect(links().map(([, href]) => href).sort()).toEqual([`/app/cinema/works/${id}`, `/app/cinema/works/${run.id}`].sort());
});
