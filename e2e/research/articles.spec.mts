import { randomUUID } from "node:crypto";
import { expect, type Page, test } from "@playwright/test";
import { heading, newVisitor, removePeople } from "../accounts/people.mts";
import { button, newOwner } from "../cms/pages.mts";
import { removeImages, storedImage } from "../cms/stored-images.mts";
import { record } from "../made.mts";
import { addItem, address, download, removeResearch, status, upload } from "./items.mts";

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

const newArticle = "/admin/research/new?kind=article";
const words = (page: Page, label = "Text of the article") =>
  page.getByRole("textbox", { name: label, exact: true });
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

test("an article is written, published with its image and PDF, and taken off", async ({ browser }) => {
  const { page } = await newOwner(browser);
  const visitor = await newVisitor(browser);
  const title = `E2E article ${randomUUID().slice(0, 8)}`;
  const slug = address("article");
  const path = `/insights/${slug}`;
  const alt = record("images", `E2E in article ${randomUUID()}`);
  const id = await addItem(page, title, slug, newArticle);

  await button(page, "Publish").click();
  await expect(page.getByText("Write the text of the article.")).toBeVisible();
  await page.getByLabel("Summary", { exact: true }).fill("E2E summary");
  await page.getByLabel("Date", { exact: true }).fill("2020-01-31");
  await page.getByLabel("Category").fill("E2E category");
  await words(page).fill("E2E first paragraph");
  await words(page).press("End");
  await button(page, "Image").first().click();
  const image = page.locator("#body-image-file");
  await image.setInputFiles({ name: "e2e.png", mimeType: "image/png", buffer: png });
  await page.locator("#body-image-alt").fill(alt);
  await button(page, "Add image").first().click();
  await expect(page.getByRole("img", { name: alt })).toBeVisible();
  const { id: imageId } = storedImage(alt);

  await page.getByLabel("Title in Nepali").fill("परीक्षण");
  await words(page, "Text in Nepali").fill("यो परीक्षण हो");
  await button(page, "Save draft").click();
  await expect(page.getByText("Draft saved.")).toBeVisible();
  expect(await status(visitor, path)).toBe(404);
  expect(await status(visitor, `/files/${imageId}`)).toBe(404);

  // Without a PDF first.
  await button(page, "Publish").click();
  await expect(page.getByText("Published. Visitors can see it now.")).toBeVisible();
  await visitor.goto("/insights");
  await visitor.getByRole("link", { name: title, exact: true }).click();
  await expect(visitor).toHaveURL(path);
  await expect(heading(visitor, title)).toBeVisible();
  await expect(visitor.getByText("E2E first paragraph")).toBeVisible();
  await expect(visitor.getByText("यो परीक्षण हो")).toBeVisible();
  await visitor.getByRole("img", { name: alt }).scrollIntoViewIfNeeded();
  await expect
    .poll(() =>
      visitor.getByRole("img", { name: alt }).evaluate((found: HTMLImageElement) => found.naturalWidth),
    )
    .toBe(1);
  await expect(visitor.getByRole("link", { name: /^Download PDF/ })).toHaveCount(0);
  // An article is not a document, and has no page there.
  expect(await status(visitor, `/documents/${slug}`)).toBe(404);
  expect(await (await visitor.request.get("/documents")).text()).not.toContain(title);

  await upload(page, "E2E article PDF");
  await button(page, "Publish").click();
  await expect(page.getByText("Published. Visitors can see it now.")).toBeVisible();
  await visitor.reload();
  const file = await download(visitor, visitor.getByRole("link", { name: /^Download PDF/ }));
  expect(file.name).toBe(`${title}.pdf`);
  expect(file.text).toContain("E2E article PDF");

  page.once("dialog", (dialog) => dialog.accept());
  await button(page, "Take off the site").click();
  await expect(page.getByText(/^Taken off the site/)).toBeVisible();
  for (const gone of [path, `/files/${id}`, `/files/${imageId}`]) {
    expect(await status(visitor, gone), gone).toBe(404);
  }
});

test("an article is shared by plain links, and its address can be copied", async ({ browser }) => {
  const { page } = await newOwner(browser);
  const slug = address("shared");
  await addItem(page, "E2E shared", slug, newArticle);
  await page.getByLabel("Summary", { exact: true }).fill("E2E summary");
  await words(page).fill("E2E shared text");
  await button(page, "Publish").click();
  await expect(page.getByText("Published. Visitors can see it now.")).toBeVisible();

  const visitor = await newVisitor(browser);
  await visitor.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  const elsewhere: string[] = [];
  visitor.on("request", (request) => {
    if (new URL(request.url()).hostname !== "localhost") elsewhere.push(request.url());
  });
  await visitor.goto(`/insights/${slug}`);
  const full = `https://emergentinvestment.com/insights/${slug}`;
  for (const name of ["LinkedIn", "Facebook", "X"]) {
    const link = visitor.getByRole("link", { name: `Share on ${name} (new tab)`, exact: true });
    expect(decodeURIComponent((await link.getAttribute("href")) ?? "")).toContain(full);
  }
  await expect(visitor.getByRole("link", { name: "Share by email" })).toHaveAttribute("href", /^mailto:\?/);
  await button(visitor, "Copy link").click();
  await expect(visitor.getByText("Link copied.")).toBeVisible();
  expect(await visitor.evaluate(() => navigator.clipboard.readText())).toBe(full);
  // Showing the buttons told no other site about this reader.
  expect(elsewhere).toEqual([]);

  const extra = async () =>
    visitor.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(await extra()).toBe(0);
  await visitor.setViewportSize({ width: 375, height: 812 });
  expect(await extra()).toBe(0);
});

test("an article is imported from Markdown and HTML without images or scripts", async ({ browser }) => {
  const { page } = await newOwner(browser);
  await addItem(page, "E2E import", address("import"), newArticle);
  const loaded: string[] = [];
  page.on("request", (request) => loaded.push(request.url()));
  page.on("dialog", (dialog) => dialog.accept());
  const choose = (name: string, content: string) =>
    page
      .getByLabel("Import “Text of the article” from a file")
      .setInputFiles({ name, mimeType: "text/plain", buffer: Buffer.from(content) });

  await choose(
    "e2e.md",
    "---\ntitle: E2E\n---\n\n# E2E main\n\nSome **bold** words.\n\n## E2E part\n\n- one\n- two\n\n![x](https://example.com/e2e.png)\n\n| a | b |\n|---|---|\n| c | d |\n\n<script>window.e2eRan = 1</script>\n",
  );
  await expect(page.getByText("The text is imported, but not saved yet. Read it through.")).toBeVisible();
  await expect(page.getByText("The main heading “E2E main” was left out")).toBeVisible();
  await expect(page.getByText(/^1 image\./)).toBeVisible();
  await expect(page.getByText("1 script.")).toBeVisible();
  await expect(words(page).locator("strong")).toHaveText("bold");
  await expect(words(page).getByRole("heading", { level: 2, name: "E2E part" })).toBeVisible();
  await expect(words(page).locator("td")).toHaveCount(2);

  await choose(
    "e2e.html",
    '<html><body><p>E2E second <a href="javascript:window.e2eRan=1">bad</a></p><img src="https://example.com/e2e.png" onerror="window.e2eRan=1"></body></html>',
  );
  await expect(words(page)).toHaveText("E2E second bad");
  await expect(words(page).locator("a, img")).toHaveCount(0);
  expect(await page.evaluate(() => "e2eRan" in window)).toBe(false);
  expect(loaded.filter((url) => url.includes("example.com"))).toEqual([]);

  // Saved, and still there after loading the page again.
  await button(page, "Save draft").click();
  await expect(page.getByText("Draft saved.")).toBeVisible();
  await page.reload();
  await expect(words(page)).toHaveText("E2E second bad");

  await choose("e2e.txt", "x");
  await expect(page.getByText("Choose a Markdown file (.md) or an HTML file (.html).")).toBeVisible();
  await expect(words(page)).toHaveText("E2E second bad");
});
