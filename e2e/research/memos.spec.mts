import { randomUUID } from "node:crypto";
import { expect, type Page, test } from "@playwright/test";
import { lit, runSql } from "../../scripts/local-supabase.mts";
import { newVisitor, removePeople } from "../accounts/people.mts";
import { address, removeResearch } from "./items.mts";

/* The sidebar with the years. The items are put straight into the database. */

const clear = async () => {
  await removeResearch();
  await removePeople();
};
test.beforeAll(clear);
test.afterAll(clear);

const mark = randomUUID().slice(0, 8);
type Item = { title: string; date: string; visibility?: string; status?: string; kind?: string };
function add(items: Item[]): string[] {
  const rows = items.map((item) => ({ ...item, slug: address("memo") }));
  runSql(`insert into public.publications (slug, kind, visibility, status, title, summary, published_at, file_path) values ${rows
    .map(({ slug, title, date, kind = "article", visibility = "public", status = "published" }) =>
      `(${lit(slug)}, ${lit(kind)}, ${lit(visibility)}, ${lit(status)}, ${lit(title)}, 'E2E summary', ${lit(date)}, ${kind === "document" ? lit(`${randomUUID()}.pdf`) : "null"})`)
    .join(",")};`);
  return rows.map(({ slug }) => slug);
}

const memos = (page: Page) => page.getByRole("navigation", { name: "Memos by year" });
const year = (page: Page, name: string) =>
  memos(page).locator("details", { has: page.locator("summary", { hasText: name }) }).last();

test("years open by keyboard, hold only what is public, and mark the open article", async ({ browser }) => {
  const long = `E2E ${"very long title ".repeat(11)}${mark}`.slice(0, 200);
  const [newest, old] = add([
    // Kathmandu is ahead of UTC: there, this is already 2099. Hidden until then.
    { title: `E2E future ${mark}`, date: "2098-12-31T18:20:00Z" },
    // 23:59 on 31 December in Kathmandu, and one minute later.
    { title: `E2E last minute ${mark}`, date: "1998-12-31T18:14:00Z" },
    { title: `E2E new year ${mark}`, date: "1998-12-31T18:15:00Z" },
    { title: long, date: "1999-06-01T00:00:00Z" },
    { title: `परीक्षण ${mark}`, date: "1999-06-02T00:00:00Z" },
    { title: `E2E draft ${mark}`, date: "1997-01-02T00:00:00Z", status: "draft" },
    { title: `E2E exclusive ${mark}`, date: "1996-01-02T00:00:00Z", visibility: "selected" },
    { title: `E2E for investors ${mark}`, date: "1995-01-02T00:00:00Z", visibility: "investors" },
    { title: `E2E paper ${mark}`, date: "1994-01-02T00:00:00Z", kind: "document" },
  ]).slice(1, 3);
  const page = await newVisitor(browser);
  await page.goto("/insights");
  const first = memos(page).locator("details").first();
  await expect(first).toHaveAttribute("open", "");
  await expect(memos(page).locator("details[open]")).toHaveCount(1);

  const in1999 = year(page, "1999");
  if ((await in1999.getAttribute("open")) === null) {
    await in1999.locator("summary").focus();
    await page.keyboard.press("Enter");
  }
  await expect(in1999.getByRole("link")).toHaveCount(3);
  await expect(in1999.getByRole("link", { name: `परीक्षण ${mark}` })).toBeVisible();
  await expect(year(page, "1998").locator("a")).toHaveCount(1);

  const html = await (await page.request.get("/insights")).text();
  for (const secret of ["future", "draft", "exclusive", "for investors", "paper"]) {
    expect(html, secret).not.toContain(`E2E ${secret} ${mark}`);
  }
  for (const hidden of ["2099", "1997", "1996", "1995", "1994"]) {
    await expect(memos(page).locator("summary", { hasText: hidden })).toHaveCount(0);
  }

  // In an article, its own year is open and it is marked. Another year stays closed.
  await page.goto(`/insights/${newest}`);
  await expect(year(page, "1998")).toHaveAttribute("open", "");
  await expect(memos(page).locator('[aria-current="page"]:visible')).toContainText(`E2E last minute ${mark}`);
  const article = await (await page.request.get(`/insights/${old}`)).text();
  for (const secret of ["future", "draft", "exclusive", "for investors", "paper"]) {
    expect(article, secret).not.toContain(`E2E ${secret} ${mark}`);
  }

  // On a phone the article comes first, and the memos are one closed row below it.
  await page.setViewportSize({ width: 375, height: 812 });
  const row = memos(page).locator("summary:visible");
  await expect(row).toHaveCount(1);
  const [text, below] = [await page.getByRole("heading", { level: 1 }).boundingBox(), await row.boundingBox()];
  expect(below?.y ?? 0).toBeGreaterThan(text?.y ?? 0);
  await row.click();
  await expect(memos(page).getByRole("link", { name: `E2E last minute ${mark}` })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
});

test("200 articles in one year open quickly, without their texts and without asking for each", async ({ browser }) => {
  add(Array.from({ length: 200 }, (_, number) => ({ title: `E2E many ${mark} ${number}`, date: "1993-05-05T00:00:00Z" })));
  const page = await newVisitor(browser);
  const asked: string[] = [];
  page.on("request", (request) => asked.push(request.url()));
  await page.goto("/insights");
  const many = year(page, "1993");
  if ((await many.getAttribute("open")) === null) await many.locator("summary").click();
  await expect(many.getByRole("link").nth(199)).toBeAttached();
  await page.waitForTimeout(1500);
  expect(asked.filter((url) => url.includes("/insights/"))).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
});

test("years open without JavaScript", async ({ browser }) => {
  add([{ title: `E2E plain ${mark}`, date: "1992-05-05T00:00:00Z" }]);
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto("/insights");
  const plain = year(page, "1992");
  if ((await plain.getAttribute("open")) === null) await plain.locator("summary").click();
  await expect(plain.getByRole("link", { name: `E2E plain ${mark}` })).toBeVisible();
  await context.close();
});
