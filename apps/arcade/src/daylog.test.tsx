// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { expect, it } from "vitest";
import { putDocument } from "@lifeline/core";
import { peekTests, show, until } from "@lifeline/parts/testing";
import { arcadeApp } from "./index";
import { arcadeDaylog } from "./daylog";

peekTests([arcadeApp]);

const DAY = "2026-03-10";

function Lines() {
  const items = arcadeDaylog.useItems(DAY);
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

it("a work's line in the Daylog opens that work's page", async () => {
  const { id } = await putDocument({ type: "game", title: "Stamped", body: "", startedOn: DAY, addedOn: "2026-01-01" });
  await show(<Lines />);
  expect(await until(() => links().length === 1)).toBe(true);
  expect(links().map(([, href]) => href).sort()).toEqual([`/app/arcade/works/${id}`].sort());
});
