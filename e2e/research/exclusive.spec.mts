import { randomUUID } from "node:crypto";
import { expect, type Page, test } from "@playwright/test";
import { lit, queryRows } from "../../scripts/local-supabase.mts";
import {
  createPerson,
  investorPage,
  loggedActions,
  newVisitor,
  type Person,
  removePeople,
} from "../accounts/people.mts";
import { button, newOwner } from "../cms/pages.mts";
import { addItem, address, pdfPassword, readPdf, removeResearch, status, upload } from "./items.mts";

test.beforeAll(async () => {
  await removeResearch();
  await removePeople();
});
test.afterAll(async () => {
  await removeResearch();
  await removePeople();
});

const newPdf = "/investors/research/new";
const choice = (page: Page, person: Person) => page.getByLabel(person.email);
const saveReaders = (page: Page) => button(page, "Save who can read this").click();

test("only the chosen investors open an exclusive PDF, until the next click after a change", async ({
  browser,
}) => {
  const { page } = await newOwner(browser);
  const [one, two] = [await createPerson("investor"), await createPerson("investor")];
  const chosen = await investorPage(browser, one);
  const other = await investorPage(browser, two);
  const visitor = await newVisitor(browser);
  const title = `E2E exclusive ${randomUUID().slice(0, 8)}`;
  const slug = address("exclusive");
  const id = await addItem(page, title, slug, newPdf);
  const file = `/files/${id}`;

  await page.getByLabel("Summary", { exact: true }).fill("E2E summary");
  await page.getByLabel("Date", { exact: true }).fill("2020-01-31");
  await upload(page, "E2E exclusive PDF");
  await button(page, "Publish").click();
  await expect(page.getByText(/^Published, but nobody can read it yet\./)).toBeVisible();
  for (const who of [chosen, other, visitor]) expect(await status(who, file)).toBe(404);

  await choice(page, one).check();
  await saveReaders(page);
  await expect(page.getByText("Saved. 1 investor can read it.", { exact: true })).toBeVisible();
  expect(await status(chosen, file)).toBe(200);
  expect(await status(other, file)).toBe(404);
  expect(await status(visitor, file)).toBe(404);

  // It really is the file, and it is locked.
  const arrived = await (await chosen.request.get(file)).body();
  expect(readPdf(arrived).opens).toBe(false);
  expect(readPdf(arrived, await pdfPassword(page, id)).text).toContain("E2E exclusive PDF");

  // Nothing public, and nothing in /admin, knows it.
  for (const path of ["/", "/documents", "/insights"]) {
    expect(await (await visitor.request.get(path)).text(), path).not.toContain(title);
  }
  expect(await status(visitor, `/documents/${slug}`)).toBe(404);
  expect(await (await page.request.get("/admin/research")).text()).not.toContain(title);
  expect(await status(page, `/admin/research/${id}`)).toBe(404);

  // A second tab that still shows the old choice cannot bring anyone back.
  const old = await page.context().newPage();
  await old.goto(`/investors/research/${id}`);
  await expect(choice(old, one)).toBeChecked();

  await choice(page, one).uncheck();
  await saveReaders(page);
  await expect(page.getByText("Saved. Nobody can read it yet.", { exact: true })).toBeVisible();
  expect(await status(chosen, file)).toBe(404);

  await choice(old, two).check();
  await saveReaders(old);
  await expect(old.getByText(/^Nothing was changed\./)).toBeVisible();
  expect(await status(chosen, file)).toBe(404);
  expect(await status(other, file)).toBe(404);

  page.on("dialog", (dialog) => dialog.accept());
  await page.getByLabel("All investors", { exact: true }).check();
  await saveReaders(page);
  await expect(page.getByText("Saved. All investors can read it.", { exact: true })).toBeVisible();
  expect(await status(chosen, file)).toBe(200);
  expect(await status(other, file)).toBe(200);
  expect(await status(visitor, file)).toBe(404);

  await button(page, "Take out of the portal").click();
  await expect(page.getByText(/^Taken out of the portal/)).toBeVisible();
  expect(await status(chosen, file)).toBe(404);

  // Staff who open the PDF leave a record, with the kind of device. Investors do not.
  const openings = () =>
    queryRows<{ device: string }>(`select device from public.activity_log
      where target_id = ${lit(id)} and action = 'file.pdf-opened'`);
  const before = openings().length;
  expect(await status(page, file)).toBe(302);
  expect(openings()).toHaveLength(before + 1);
  expect(openings().at(-1)?.device).toMatch(/^[A-Z][A-Za-z ]+ on [A-Za-z ]+, computer$/);
  await page.goto("/admin/dashboard/activity?about=files");
  await expect(page.getByRole("cell", { name: "Exclusive PDF opened" }).first()).toBeVisible();
  await page.goto(`/investors/research/${id}/settings`);
  await expect(page.getByText("Last published by")).toBeVisible();
  expect(loggedActions(id)).toEqual([
    "research.added",
    "research.pdf-password-made",
    "research.published",
    "research.readers-changed",
    "research.pdf-password-shown",
    ...Array(2).fill("research.readers-changed"),
    "research.unpublished",
  ]);
});

test("neither area changes the items of the other, also by hand", async ({ browser }) => {
  const { page } = await newOwner(browser);
  const investor = await investorPage(browser, await createPerson("investor"));
  const open = await addItem(page, "E2E public one", address("open"));
  const closed = await addItem(page, "E2E closed one", address("closed"), newPdf);
  const ask = (who: Page, area: string, body: object) =>
    who.evaluate(
      async ([path, text]) => (await fetch(path, { method: "POST", body: text })).status,
      [`/${area}/research/request`, JSON.stringify(body)] as const,
    );
  const nobody = { everyone: false, investors: [] };
  const readers = { do: "readers", opened: nobody, readers: { everyone: true, investors: [] } };

  expect(await ask(page, "investors", { ...readers, id: open })).toBe(500);
  expect(await ask(page, "admin", { ...readers, id: closed })).toBe(500);
  expect(await ask(page, "admin", { do: "delete", id: closed, title: "E2E closed one" })).toBe(500);
  expect(await ask(page, "investors", { do: "delete", id: open, title: "E2E public one" })).toBe(500);
  expect(await ask(investor, "investors", { ...readers, id: closed })).toBe(401);
  expect(
    queryRows(`
      select visibility from public.publications
      where id in (${lit(open)}, ${lit(closed)}) order by visibility
    `),
  ).toEqual([{ visibility: "public" }, { visibility: "selected" }]);
});

test("the preview of an exclusive item looks like the portal and has no share links", async ({ browser }) => {
  const { page } = await newOwner(browser);
  const title = "E2E exclusive preview";
  await addItem(page, title, address("preview"), "/investors/research/new?kind=article");
  await page.getByRole("textbox", { name: "Text of the article", exact: true }).fill("E2E secret words");
  await button(page, "Preview").click();
  const frame = page.frameLocator("iframe");
  await expect(frame.getByRole("heading", { level: 1, name: title })).toBeVisible();
  await expect(frame.getByText("E2E secret words")).toBeVisible();
  await expect(frame.getByText("Investor portal")).toBeVisible();
  await expect(frame.getByRole("link", { name: /^Share/ })).toHaveCount(0);
});
