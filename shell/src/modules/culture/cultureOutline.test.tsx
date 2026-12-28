// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { expect, it } from "vitest";
import { createWorkspace, putDocument, saveModuleTheme, setCurrentWorkspace } from "@lifeline/core";
import { peekTests, settle, show, until } from "@lifeline/parts/testing";
import { cinemaApp } from "@lifeline/app-cinema";
import { discothequeApp } from "@lifeline/app-discotheque";
import { PlaceTheme, ThemeWorkspaceProvider } from "../../theme/placeTheme";
import "./cultureTheme";

// A theme changes tokens, never layout (ADR 0143): a Culture page draws the same
// elements in the same order in Lifeline's theme and in Culture's.

peekTests([cinemaApp, discothequeApp]);

it.each([
  [cinemaApp, "movie"],
  [discothequeApp, "music"],
])("draws the same elements in both themes: $title", async (app, type) => {
  setCurrentWorkspace((await createWorkspace("Personal", ["culture"])).id);
  await putDocument({ type, title: "Liked work", body: "", engagement: "DONE", addedOn: "2026-01-01", liked: true, rating: 4 } as never);
  const Screen = app.screens![0]!.component;
  await show(
    <ThemeWorkspaceProvider>
      <PlaceTheme place={{ moduleId: "culture" }} asChild>
        <main>
          <Screen />
        </main>
      </PlaceTheme>
    </ThemeWorkspaceProvider>,
  );
  const theme = () => document.querySelector("main")?.getAttribute("data-theme");
  const outline = () => [...document.querySelectorAll("main *")].map((el) => `${el.tagName}[${el.getAttribute("role") ?? ""}]`);

  expect(await until(() => !!document.querySelector('[aria-label="4 stars"]'))).toBe(true);
  await settle(100);
  expect(theme()).toBe("lifeline");
  const lifeline = outline();

  await saveModuleTheme("culture", "culture");
  expect(await until(() => theme() === "culture")).toBe(true);
  await settle(100);
  expect(outline()).toEqual(lifeline);
});
