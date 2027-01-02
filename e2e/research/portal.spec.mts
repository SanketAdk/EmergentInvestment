import { randomUUID } from "node:crypto";
import { expect, type Page, test } from "@playwright/test";
import {
  createPerson,
  heading,
  investorPage,
  newVisitor,
  type Person,
  removePeople,
} from "../accounts/people.mts";
import { button, newOwner } from "../cms/pages.mts";
import { removeImages, storedImage } from "../cms/stored-images.mts";
import { record } from "../made.mts";
import { addItem, address, download, pdfPassword, readPdf, removeResearch, status, upload } from "./items.mts";

test.beforeAll(async () => {
  await removeResearch();
  await removeImages();
  await removePeople();
});
test.afterAll(async () => {
  await removeResearch();
  await removeImages();
  await removePeople();
});

const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

async function choose(page: Page, person: Person, may: boolean): Promise<void> {
  await page.getByLabel(person.email).setChecked(may);
  await button(page, "Save who can read this").click();
  await expect(page.getByText(may ? /^Saved\. 1 investor/ : /^Saved\. Nobody/)).toBeVisible();
}

test("an investor finds, reads and downloads what is theirs, until it is taken away", async ({ browser }) => {
  const { page } = await newOwner(browser);
  const [one, two] = [await createPerson("investor"), await createPerson("investor")];
  const word = `e2e${randomUUID().slice(0, 8)}`;
  const title = `E2E portal ${word}`;
  const slug = address("portal");
  const path = `/portal/research/${slug}`;
  const alt = record("images", `E2E in portal ${randomUUID()}`);
  const id = await addItem(page, title, slug, "/investors/research/new?kind=article");
  await page.getByLabel("Summary", { exact: true }).fill("E2E summary");
  await page.getByLabel("Date", { exact: true }).fill("2020-01-31");
  await page.getByLabel("Category").fill(`Category ${word}`);
  await page.getByRole("textbox", { name: "Text of the article", exact: true }).fill("E2E exclusive words");
  await button(page, "Image").first().click();
  await page.locator("#body-image-file").setInputFiles({ name: "e2e.png", mimeType: "image/png", buffer: png });
  await page.locator("#body-image-alt").fill(alt);
  await button(page, "Add image").first().click();
  await expect(page.getByRole("img", { name: alt })).toBeVisible();
  const imageFile = `/files/${storedImage(alt).id}`;
  await upload(page, "E2E portal PDF");
  await button(page, "Publish").click();
  await expect(page.getByText(/^Published, but nobody/)).toBeVisible();
  await choose(page, one, true);

  // Right after logging in, without loading the page again.
  const reader = await investorPage(browser, one);
  const other = await investorPage(browser, two);
  await reader.getByLabel("Search titles, summaries and tags").fill(word.toUpperCase());
  await button(reader, "Search").click();
  await expect(reader.getByText("1 item found.")).toBeVisible();
  await expect(reader.getByText(/For investors only/)).toBeVisible();
  await reader.getByLabel("Category", { exact: true }).selectOption(`Category ${word}`);
  await button(reader, "Search").click();
  await expect(reader.getByText("1 item found.")).toBeVisible();
  await reader.getByRole("link", { name: "Show everything" }).click();
  await reader.getByRole("link", { name: title, exact: true }).click();
  await expect(reader).toHaveURL(path);
  await expect(heading(reader, title)).toBeVisible();
  await expect(reader.getByText("E2E exclusive words")).toBeVisible();
  await reader.getByRole("img", { name: alt }).scrollIntoViewIfNeeded();
  await expect
    .poll(() =>
      reader.getByRole("img", { name: alt }).evaluate((image: HTMLImageElement) => image.naturalWidth),
    )
    .toBe(1);
  await expect(reader.getByRole("link", { name: /^Share/ })).toHaveCount(0);
  await expect(button(reader, "Copy link")).toHaveCount(0);
  const file = await download(reader, reader.getByRole("link", { name: /^Download PDF/ }));
  expect(file.name).toBe(`${title}.pdf`);
  const password = await pdfPassword(page, id);
  expect(readPdf(file.bytes, password).text).toContain("E2E portal PDF");
  await expect(reader.getByText("This PDF needs a password. Ask us for it.")).toBeVisible();
  expect(await reader.content()).not.toContain(password);

  // The other investor learns nothing, not even that it exists.
  const never = await status(other, `/portal/research/${address("never")}`);
  expect(never).toBe(404);
  for (const closed of [path, `/files/${id}`, imageFile]) {
    expect(await status(other, closed), closed).toBe(404);
  }
  const theirs = await (await other.request.get(`/portal?q=${word}`)).text();
  expect(theirs).toContain("0 items found.");
  expect(theirs).not.toContain(title);
  expect(theirs).not.toContain(`Category ${word}`);
  expect(await (await other.request.get(path)).text()).not.toContain(title);

  // A visitor is sent to the login, and no public list has it.
  const visitor = await newVisitor(browser);
  await visitor.goto(path);
  await expect(visitor).toHaveURL("/login");
  for (const list of ["/insights", "/documents", `/insights/${slug}`]) {
    expect(await (await visitor.request.get(list)).text(), list).not.toContain(title);
  }

  // Taken away: the next click finds nothing.
  await reader.goto("/portal");
  await expect(reader.getByRole("link", { name: title, exact: true })).toBeVisible();
  await choose(page, one, false);
  const answer = reader.waitForResponse((response) => new URL(response.url()).pathname === path);
  await reader.getByRole("link", { name: title, exact: true }).click();
  expect((await answer).status()).toBe(404);
  for (const closed of [`/files/${id}`, imageFile]) {
    expect(await status(reader, closed), closed).toBe(404);
  }
  await reader.goto("/portal");
  await expect(reader.getByText(title)).toHaveCount(0);
});

test("the portal shows public research too, and fits a phone", async ({ browser }) => {
  const { page } = await newOwner(browser);
  const title = `E2E open ${randomUUID().slice(0, 8)}`;
  const slug = address("open-portal");
  await addItem(page, title, slug, "/admin/research/new?kind=article");
  await page.getByLabel("Summary", { exact: true }).fill("E2E summary");
  await page.getByRole("textbox", { name: "Text of the article", exact: true }).fill("E2E open words");
  await button(page, "Publish").click();
  await expect(page.getByText("Published. Visitors can see it now.")).toBeVisible();

  const reader = await investorPage(browser, await createPerson("investor"));
  await reader.setViewportSize({ width: 375, height: 812 });
  for (const path of ["/portal", `/portal/research/${slug}`]) {
    await reader.goto(path);
    await expect(reader.getByText(title).first()).toBeVisible();
    const extra = await reader.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(extra, path).toBe(0);
  }
});
