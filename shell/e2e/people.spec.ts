import { expect, type Page } from "@playwright/test";
import { test } from "./support/test";
import { inCore } from "./support/core";
import { openPalette } from "./support/palette";
import { selectText } from "./support/selection";

/**
 * People (ADR 0113): a Person is made from a name alone — from the palette,
 * the phone's capture sheet or a name selected in a Day — linked by name or
 * alias, peeked from a link, and opened on their page from the Peek.
 */

const PERSON = "contacts_person";

async function workLocally(page: Page) {
  const local = page.getByRole("button", { name: "Work locally" });
  await local.waitFor({ timeout: 3000 }).then(() => local.click(), () => {});
}

/** The stored People, by name. */
async function people(page: Page): Promise<{ id: string; title: string; aliases?: string[]; relationship?: string; tags?: string[] }[]> {
  return inCore(page, async (core, type: string) => (await core.documentsOf(type)) as never, PERSON);
}

async function personNamed(page: Page, title: string) {
  return (await people(page)).find((p) => p.title === title);
}

/** A Day reading `body`, opened in the Journal; its id. */
async function openDay(page: Page, date: string, body: string): Promise<string> {
  await page.goto("/app/journal");
  await workLocally(page);
  const id = await inCore(page, async (core, a: { date: string; body: string }) => (await core.createDocument({ type: "daily", title: a.date, body: a.body })).id as string, { date, body });
  await page.goto(`/app/journal?d=${date}`);
  await workLocally(page);
  await expect(page.locator(".cm-content")).toContainText(body);
  return id;
}

test("a Person made from the palette is given aliases, a Relationship and Tags in their Peek, and opens on their page", async ({ page }) => {
  await page.goto("/app/people");
  await workLocally(page);
  await openPalette(page);
  await page.keyboard.type("Add person");
  await page.getByRole("option", { name: /Add person/ }).first().click();

  const dialog = page.getByRole("dialog", { name: "Add a person" });
  await dialog.getByLabel("Name", { exact: true }).fill("Anne Dupont");
  await dialog.getByRole("button", { name: "Add" }).click();

  // The new Person opens in a Peek where the user is.
  const peek = page.getByRole("dialog", { name: "Anne Dupont" });
  await expect(peek).toBeVisible();
  await peek.getByLabel("Aliases").fill("Mum");
  await peek.getByLabel("Aliases").press("Enter");
  await peek.getByLabel("Relationship").fill("my mother");
  await peek.getByLabel("Relationship").press("Enter");
  await peek.getByLabel("Tags").fill("family");
  await peek.getByLabel("Tags").press("Enter");
  await expect.poll(() => personNamed(page, "Anne Dupont")).toMatchObject({ aliases: ["Mum"], relationship: "my mother", tags: ["family"] });

  await peek.getByRole("button", { name: "Open in World" }).click();
  await expect(page).toHaveURL(/\/app\/people\/person\//);
  await expect(page.getByRole("heading", { level: 1, name: "Anne Dupont" })).toBeVisible();
  await expect(page.getByLabel("Relationship")).toHaveValue("my mother");
  await expect(page.getByText("also Mum")).toBeVisible();
});

test("Add person composes the title from the Given and Family name until a title is typed, and again once it is cleared", async ({ page }) => {
  await page.goto("/app/people");
  await workLocally(page);
  await openPalette(page);
  await page.keyboard.type("Add person");
  await page.getByRole("option", { name: /Add person/ }).first().click();

  const dialog = page.getByRole("dialog", { name: "Add a person" });
  // Opened empty, it starts on the Given name.
  await expect(dialog.getByLabel("Given name")).toBeFocused();
  await dialog.getByLabel("Given name").fill("Anne");
  await dialog.getByLabel("Family name").fill("Dupont");
  await expect(dialog.getByLabel("Name", { exact: true })).toHaveValue("Anne Dupont");
  // Cleared, a typed title gives the names the title back.
  await dialog.getByLabel("Name", { exact: true }).fill("Mum");
  await dialog.getByLabel("Name", { exact: true }).fill("");
  await dialog.getByLabel("Given name").fill("Annie");
  await expect(dialog.getByLabel("Name", { exact: true })).toHaveValue("Annie Dupont");
  await dialog.getByLabel("Given name").fill("Anne");
  // A typed title wins: the names no longer rewrite it.
  await dialog.getByLabel("Name", { exact: true }).fill("Mum");
  await dialog.getByLabel("Family name").fill("Martin");
  await expect(dialog.getByLabel("Name", { exact: true })).toHaveValue("Mum");
  await dialog.getByRole("button", { name: "Add" }).click();

  const peek = page.getByRole("dialog", { name: "Mum" });
  await expect(peek.getByLabel("Given name")).toHaveValue("Anne");
  await expect(peek.getByLabel("Family name")).toHaveValue("Martin");
  await expect.poll(() => personNamed(page, "Mum")).toMatchObject({ givenName: "Anne", familyName: "Martin" });
  // Editing a name never touches the title.
  await peek.getByLabel("Given name").fill("Annie");
  await peek.getByLabel("Given name").press("Enter");
  await expect.poll(() => personNamed(page, "Mum")).toMatchObject({ givenName: "Annie", familyName: "Martin" });
});

test("[[Mum]] and [[Anne Dupont]] land on one Person, whose page lists the Day's links as backlinks and whose body is written there", async ({ page }) => {
  await page.goto("/app/people");
  await workLocally(page);
  const id = await inCore(page, async (core, type: string) => (await core.createDocument({ type, title: "Anne Dupont", fields: { aliases: ["Mum"], relationship: "my mother" } })).id as string, PERSON);

  await openDay(page, "2001-02-03", "Lunch with [[Mum]], then [[Anne Dupont]] again.");
  await expect(page.locator(".cm-wikilink")).toHaveCount(2);
  await expect(page.locator(".cm-wikilink-unresolved")).toHaveCount(0);

  await page.goto(`/app/people/person/${id}`);
  await workLocally(page);
  // The Day is on their timeline once, though it links to them by alias and by name.
  await expect(page.getByRole("region", { name: "Timeline" }).getByRole("button", { name: /^2001-02-03/ })).toHaveCount(1);
  await page.getByRole("region", { name: "About them" }).locator(".cm-content").click();
  await page.keyboard.type("Grows tomatoes.");
  await expect.poll(async () => (await personNamed(page, "Anne Dupont")) as { body?: string } | undefined).toMatchObject({ body: "Grows tomatoes." });
});

test("a link with no page becomes a Person, and then leads to them", { tag: "@also-phone" }, async ({ page }) => {
  const dayId = await openDay(page, "2001-02-05", "Coffee with [[Léa Martin]].");
  await expect(page.locator(".cm-wikilink-unresolved")).toHaveCount(1);
  await page.getByRole("button", { name: /Reading mode/ }).click();
  await page.locator("a.wikilink-unresolved", { hasText: "Léa Martin" }).click();

  // Thought first, chosen by Enter; nothing is made until one is picked.
  const offer = page.getByRole("dialog", { name: "Make “Léa Martin”" });
  await expect(offer.getByRole("option").first()).toHaveText(/^Thought/);
  await offer.getByRole("option", { name: "Person", exact: true }).click();
  expect(await personNamed(page, "Léa Martin")).toBeUndefined();

  // Through Contacts' own Intake, as the Selection menu does.
  const dialog = page.getByRole("dialog", { name: "Add a person" });
  await expect(dialog.getByLabel("Name", { exact: true })).toHaveValue("Léa Martin");
  await dialog.getByRole("button", { name: "Add" }).click();

  await expect.poll(() => personNamed(page, "Léa Martin")).toBeDefined();
  await expect(page.getByRole("dialog", { name: "Léa Martin" })).toBeVisible();
  await expect(page.locator("a.wikilink-unresolved")).toHaveCount(0);
  expect(await inCore(page, async (core, id: string) => (await core.getDocument(id))?.body, dayId)).toBe("Coffee with [[Léa Martin]].");
});

test("the link offer's choices are reached again by Tab and Shift+Tab, and Enter still makes a Thought", async ({ page }) => {
  await openDay(page, "2001-02-06", "Tea with [[Paul Leroy]].");
  await page.getByRole("button", { name: /Reading mode/ }).click();
  await page.locator("a.wikilink-unresolved", { hasText: "Paul Leroy" }).click();

  const offer = page.getByRole("dialog", { name: "Make “Paul Leroy”" });
  const list = offer.getByRole("listbox", { name: "What to make" });
  const close = offer.getByRole("button", { name: "Close" });
  await expect(list).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(close).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(list, "Tab comes back round to the choices").toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(close).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(list, "Shift+Tab comes back to them too").toBeFocused();

  // The Person's form, closed, makes nothing and gives the focus back to the link; Enter there offers again.
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog", { name: "Add a person" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("a.wikilink-unresolved", { hasText: "Paul Leroy" })).toBeFocused();
  expect(await personNamed(page, "Paul Leroy")).toBeUndefined();
  // Reopened while it still fades out, a dialog doesn't take the focus again.
  await expect(offer).toHaveCount(0);
  await page.keyboard.press("Enter");
  await expect(list).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(offer).toHaveCount(0);
  await expect(page.getByRole("dialog", { name: "Paul Leroy" })).toBeVisible();
});

test("a name selected in a Day becomes a Person under World, and a link to them", async ({ page }) => {
  const dayId = await openDay(page, "2001-02-04", "Met Léa Martin at the market.");
  await selectText(page.locator(".cm-content"), "Léa Martin");
  await page.getByRole("button", { name: "Selection menu" }).click();
  await page.getByRole("dialog", { name: "Selection menu" }).getByRole("group", { name: "World" }).getByRole("option", { name: "Person", exact: true }).click();

  const dialog = page.getByRole("dialog", { name: "Add a person" });
  // Opened on a name, it starts on the Name.
  await expect(dialog.getByLabel("Name", { exact: true })).toHaveValue("Léa Martin");
  await expect(dialog.getByLabel("Name", { exact: true })).toBeFocused();
  await dialog.getByRole("button", { name: "Add" }).click();

  await expect.poll(() => personNamed(page, "Léa Martin")).toBeDefined();
  await expect.poll(() => inCore(page, async (core, id: string) => (await core.getDocument(id))?.body, dayId)).toBe("Met [[Léa Martin]] at the market.");
  await expect(page).toHaveURL((u) => u.pathname === "/app/journal");
});

test("the phone's capture sheet offers Add person under People", { tag: "@phone" }, async ({ page }) => {
  await page.goto("/app/people");
  await workLocally(page);
  await page.getByRole("button", { name: "Capture" }).click();
  const sheet = page.getByRole("dialog", { name: "Capture" });
  await sheet.getByRole("button", { name: /Add person/ }).click();

  const dialog = page.getByRole("dialog", { name: "Add a person" });
  await dialog.getByLabel("Name", { exact: true }).fill("Marc Petit");
  await dialog.getByRole("button", { name: "Add" }).click();
  await expect.poll(() => personNamed(page, "Marc Petit")).toMatchObject({ type: PERSON });
});

test("a Person's Contact details are added through the dialog, act by kind, and go quiet when marked former", async ({ page }) => {
  await page.goto("/app/people");
  await workLocally(page);
  const id = await inCore(page, async (core, type: string) => (await core.createDocument({ type, title: "Anne Dupont" })).id as string, PERSON);
  await page.goto(`/app/people/person/${id}`);
  await workLocally(page);
  const section = page.getByRole("region", { name: "Contact details" });

  async function add(label: string, kind: "Phone" | "Email" | "Handle", value: string) {
    await section.getByRole("button", { name: "Add contact detail" }).click();
    const dialog = page.getByRole("dialog", { name: "Add a contact detail" });
    await dialog.getByLabel("Label").fill(label);
    await dialog.getByLabel("Kind").click();
    await page.getByRole("option", { name: kind }).click();
    await dialog.getByLabel("Value").fill(value);
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(dialog).toBeHidden();
  }
  await add("Mobile", "Phone", "+33 6 12 34 56 78");
  await add("Work", "Email", "anne@example.org");
  await add("Instagram", "Handle", "@anne_p");

  await expect(section.getByRole("link", { name: "+33 6 12 34 56 78" })).toHaveAttribute("href", "tel:+33612345678");
  await expect(section.getByRole("link", { name: "anne@example.org" })).toHaveAttribute("href", "mailto:anne@example.org");
  await expect(section.getByRole("link", { name: "@anne_p" })).toHaveAttribute("href", "https://instagram.com/anne_p");

  // Marked former in Edit (#422): kept as history, no action.
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await section.getByRole("button", { name: "Mark Mobile former" }).click();
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(section.getByRole("link", { name: "+33 6 12 34 56 78" })).toHaveCount(0);
  await expect(section.getByText("+33 6 12 34 56 78")).toBeVisible();
  await expect(section.getByText("Former", { exact: true }).first()).toBeVisible();

  // Edited, then removed.
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await section.getByRole("button", { name: "Edit Work: anne@example.org" }).click();
  await page.getByLabel("Value").fill("anne@work.example.org");
  await page.getByRole("button", { name: "Save" }).click();
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(section.getByRole("link", { name: "anne@work.example.org" })).toBeVisible();
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await section.getByRole("button", { name: "Remove Instagram" }).click();
  // Removing a row hands the keyboard to the next one (the former Mobile, listed last), and the toggle only swaps its label.
  await expect(section.getByRole("button", { name: /^Edit Mobile/ })).toBeFocused();
  await expect(page.getByRole("button", { name: "Done", exact: true })).not.toHaveAttribute("aria-pressed");
  await expect.poll(async () => ((await inCore(page, async (core, i: string) => (await core.getDocument(i)) as never, id)) as { contactDetails?: { label: string; former: boolean }[] }).contactDetails?.map((c) => `${c.label}:${c.former}`)).toEqual(["Mobile:true", "Work:false"]);
});

test("the Person page's Call uses the first current number, and a dimmed Email adds an email", async ({ page }) => {
  await page.goto("/app/people");
  await workLocally(page);
  const contactDetails = [
    { id: "c1", label: "Old", kind: "phone", value: "+33 1 11 11 11 11", former: true },
    { id: "c2", label: "Mobile", kind: "phone", value: "+33 6 12 34 56 78", former: false },
  ];
  const id = await inCore(page, async (core, a: { type: string; contactDetails: unknown }) => (await core.createDocument({ type: a.type, title: "Anne Dupont", fields: { contactDetails: a.contactDetails } })).id as string, { type: PERSON, contactDetails });
  await page.goto(`/app/people/person/${id}`);
  await workLocally(page);

  // The former number comes first in the list, yet Call skips it.
  await expect(page.getByRole("link", { name: "Call +33 6 12 34 56 78" })).toHaveAttribute("href", "tel:+33612345678");
  await expect(page.getByRole("link", { name: /^Call / })).toHaveCount(1);

  await page.getByRole("button", { name: "Email: add a contact detail" }).click();
  const dialog = page.getByRole("dialog", { name: "Add a contact detail" });
  await expect(dialog.getByLabel("Kind")).toContainText("Email");
  await dialog.getByLabel("Label").fill("Work");
  await dialog.getByLabel("Value").fill("anne@example.org");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("link", { name: "Email anne@example.org" })).toHaveAttribute("href", "mailto:anne@example.org");
});

test("the People home lists Everyone, searched by name and alias and filtered by Relationship and Tag", { tag: "@also-phone" }, async ({ page }) => {
  await page.goto("/app/people");
  await workLocally(page);
  // The seeded store already holds a Person or two; the home lists them with the three made here.
  const everyone = page.getByRole("region", { name: "Everyone" });
  await expect(everyone.getByRole("link").first()).toBeVisible();
  const before = await everyone.getByRole("link").count();
  // A letter heads its group; it is no landmark of its own.
  await expect(page.getByRole("region", { name: /^[A-Z]$/ })).toHaveCount(0);

  await inCore(
    page,
    async (core, type: string) => {
      const mk = (title: string, fields: Record<string, unknown>) => core.createDocument({ type, title, fields });
      await mk("Anne Dupont", { aliases: ["Mum-x"], relationship: "kin-x", tags: ["family-x"] });
      await mk("Léa Martin", { relationship: "kin-x", tags: ["family-x", "climbing-x"] });
      await mk("Marc Petit", { relationship: "colleague-x", tags: ["climbing-x"] });
    },
    PERSON,
  );

  await expect(everyone.getByRole("link")).toHaveCount(before + 3);
  await expect(everyone.getByRole("link", { name: /Anne Dupont\s*kin-x/ })).toContainText("Never seen");

  await page.getByLabel("Search people").fill("mum-x");
  await expect(everyone.getByRole("link")).toHaveCount(1);
  await expect(everyone.getByRole("link", { name: /Anne Dupont/ })).toBeVisible();
  await page.getByLabel("Search people").fill("");

  // On a phone the filters are under Filters.
  const pick = async (label: string, option: string) => {
    const filters = page.getByRole("button", { name: /^Filters/ });
    const phone = await filters.isVisible();
    if (phone) await filters.click();
    // On the desk the Relationship is a row of choices (#422); on a phone, and the Tag anywhere, a select.
    if (label === "Relationship" && !phone) await page.getByRole("radio", { name: option, exact: true }).click();
    else {
      await page.getByRole("combobox", { name: label }).click();
      await page.getByRole("option", { name: option, exact: true }).click();
    }
    if (phone) await page.keyboard.press("Escape");
  };
  await pick("Relationship", "kin-x");
  await expect(everyone.getByRole("link")).toHaveCount(2);
  await pick("Tag", "climbing-x");
  await expect(everyone.getByRole("link")).toHaveCount(1);
  await expect(everyone.getByRole("link", { name: /Léa Martin/ })).toBeVisible();

  await everyone.getByRole("link", { name: /Léa Martin/ }).click();
  await expect(page).toHaveURL(/\/app\/people\/person\//);
  await expect(page.getByRole("heading", { level: 1, name: "Léa Martin" })).toBeVisible();
});

test("the Relationship and Name written in place: Escape puts the stored value back, and a refused Name or rename shows under the field", async ({ page }) => {
  await page.goto("/app/people");
  await workLocally(page);
  const id = await inCore(page, async (core, a: { type: string }) => (await core.createDocument({ type: a.type, title: "Anne Dupont", fields: { relationship: "my aunt" } })).id as string, { type: PERSON });
  await page.goto(`/app/people/person/${id}`);
  await workLocally(page);

  const relationship = page.getByLabel("Relationship");
  await relationship.fill("my cousin");
  await relationship.press("Escape");
  await expect(relationship).toHaveValue("my aunt");
  await page.reload();
  await workLocally(page);
  await expect(page.getByLabel("Relationship")).toHaveValue("my aunt");
  expect((await personNamed(page, "Anne Dupont"))?.relationship).toBe("my aunt");

  // Enter writes it.
  await page.getByLabel("Relationship").fill("my cousin");
  await page.getByLabel("Relationship").press("Enter");
  await expect.poll(async () => (await personNamed(page, "Anne Dupont"))?.relationship).toBe("my cousin");

  // A Name cannot be emptied: the refusal shows under the field and the title stays.
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  const name = page.getByLabel("Name", { exact: true });
  await name.fill("");
  await name.press("Enter");
  await expect(page.getByText("Name can't be empty.")).toBeVisible();
  await expect(name).toHaveAttribute("aria-invalid", "true");
  expect(await personNamed(page, "Anne Dupont")).toBeTruthy();

  // A rename the store refuses (another Person has that name): its message shows under the field, the typed name stays, nothing is written.
  await inCore(page, async (core, a: { type: string }) => void (await core.createDocument({ type: a.type, title: "Léa Dupont" })), { type: PERSON });
  await name.fill("Léa Dupont");
  await name.press("Enter");
  await expect(page.getByText("“Léa Dupont” already exists", { exact: false })).toBeVisible();
  await expect(name).toHaveAttribute("aria-invalid", "true");
  await expect(name).toHaveValue("Léa Dupont");
  expect(await personNamed(page, "Anne Dupont")).toBeTruthy();
  expect((await people(page)).filter((p) => p.title === "Léa Dupont")).toHaveLength(1);
});

test("World opens on the People screen and its navigation has no Map", { tag: "@also-phone" }, async ({ page }) => {
  await page.goto("/module/people");
  await workLocally(page);
  await expect(page).toHaveURL(/\/app\/people$/);
  await expect(page.getByRole("region", { name: "Everyone" })).toBeVisible();
  // The sidebar on a desktop, the tabs in the Phone dock on a phone: People and Places are there, Map is not.
  await expect(page.locator('a[href="/app/people"]').filter({ visible: true }).first()).toBeVisible();
  await expect(page.locator('a[href="/app/places"]').filter({ visible: true }).first()).toBeVisible();
  await expect(page.locator('a[href="/module/people"]').filter({ visible: true }).filter({ hasText: /^Map$/ })).toHaveCount(0);
});
