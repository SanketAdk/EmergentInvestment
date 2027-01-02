import { randomUUID } from "node:crypto";
import { expect, type Page, test } from "@playwright/test";
import {
  createPerson,
  investorPage,
  loggedActions,
  newVisitor,
  removePeople,
} from "../accounts/people.mts";
import { queryRows } from "../../scripts/local-supabase.mts";
import { addPage, address as pageAddress, button, newOwner, removePages } from "../cms/pages.mts";
import { removeImages, storedImage } from "../cms/stored-images.mts";
import { record } from "../made.mts";
import { addItem, address, removeResearch, status, upload } from "./items.mts";

const clear = async () => {
  await removeResearch();
  removePages();
  await removeImages();
  await removePeople();
};
test.beforeAll(clear);
test.afterAll(clear);

const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);
/** Every place where a stranger, a search engine or a feed reader could meet a title. */
const publicPlaces = ["/", "/insights", "/documents", "/sitemap.xml", "/feed.xml"];

async function whereSeen(who: Page, words: string): Promise<string[]> {
  const found: string[] = [];
  for (const path of publicPlaces) {
    if ((await (await who.request.get(path)).text()).includes(words)) found.push(path);
  }
  return found;
}

test("a public PDF is made exclusive: it leaves the site everywhere, for everybody", async ({ browser }) => {
  const { page } = await newOwner(browser);
  const visitor = await newVisitor(browser);
  const investor = await investorPage(browser, await createPerson("investor"));
  const title = `E2E moving ${randomUUID().slice(0, 8)}`;
  const slug = address("moving");
  const path = `/documents/${slug}`;
  const id = await addItem(page, title, slug);
  await page.getByLabel("Summary", { exact: true }).fill("E2E summary");
  await page.getByLabel("Date", { exact: true }).fill("2020-01-31");
  await upload(page, "E2E moving PDF");
  await button(page, "Publish").click();
  await expect(page.getByText("Published. Visitors can see it now.")).toBeVisible();
  expect(await whereSeen(visitor, title)).toEqual(["/documents", "/feed.xml"]);
  expect(await whereSeen(visitor, slug)).toEqual(["/documents", "/sitemap.xml", "/feed.xml"]);
  expect(await status(visitor, `/files/${id}`)).toBe(302);

  // What search engines read, for a public item.
  await visitor.goto(path);
  const data = await visitor.locator('script[type="application/ld+json"]').textContent();
  expect(JSON.parse(data ?? "")).toMatchObject({ "@type": "Report", headline: title });

  // A tab that was open before the move.
  const old = await page.context().newPage();
  await old.goto(`/admin/research/${id}`);
  await expect(button(old, "Publish")).toBeEnabled();

  await page.goto(`/admin/research/${id}/settings`);
  await button(page, "Make exclusive").click();
  await expect(page.getByText("Tick this box to move the item.")).toBeVisible();
  expect(await status(visitor, path)).toBe(200);
  await page.getByLabel(/^I understand that copies already made/).check();
  await button(page, "Make exclusive").click();
  await expect(page.getByText(/^It is exclusive now, as a draft/)).toBeVisible();

  const nowhere = async () => {
    for (const who of [visitor, investor]) {
      expect(await whereSeen(who, title)).toEqual([]);
      expect(await whereSeen(who, slug)).toEqual([]);
      for (const gone of [path, `/files/${id}`]) expect(await status(who, gone), gone).toBe(404);
    }
    expect(await (await investor.request.get("/portal")).text()).not.toContain(title);
    expect(await status(investor, `/portal/research/${slug}`)).toBe(404);
  };
  await nowhere();
  await button(old, "Publish").click();
  await expect(old.getByText("This item no longer exists.")).toBeVisible();
  await nowhere();

  await page.getByRole("link", { name: "Open the item there" }).click();
  await expect(page).toHaveURL(`/investors/research/${id}`);
  await expect(page.getByText(/^Nobody can read it yet\. A change here/)).toBeVisible();
  // Until now its PDF was open to everybody, so it has no password.
  await button(page, "Publish").click();
  await expect(page.getByText(/Its PDF has no password yet\./)).toBeVisible();
  await nowhere();
  await button(page, "Create password").click();
  await expect(button(page, "Show password")).toBeVisible();
  await button(page, "Publish").click();
  await expect(page.getByText(/^Published, but nobody can read it yet\./)).toBeVisible();
  await nowhere();

  // And back.
  await page.goto(`/investors/research/${id}/settings`);
  await page.getByLabel(/^I have checked it/).check();
  await button(page, "Make public").click();
  await expect(page.getByText(/^It is with the public research now, as a draft/)).toBeVisible();
  await nowhere();
  expect(loggedActions(id)).toEqual([
    "research.added",
    "research.published",
    "research.made-exclusive",
    "research.pdf-password-made",
    "research.published",
    "research.made-public",
  ]);
});

test("an image of exclusive research is refused on a public page and in a public article", async ({ browser }) => {
  const { page } = await newOwner(browser);
  const visitor = await newVisitor(browser);
  const secret = `E2E secret ${randomUUID().slice(0, 8)}`;
  const alt = record("images", `E2E secret image ${randomUUID()}`);
  await addItem(page, secret, address("secret"), "/investors/research/new?kind=article");
  await button(page, "Image").first().click();
  await page.locator("#body-image-file").setInputFiles({ name: "e2e.png", mimeType: "image/png", buffer: png });
  await page.locator("#body-image-alt").fill(alt);
  await button(page, "Add image").first().click();
  await expect(page.getByRole("img", { name: alt })).toBeVisible();
  await button(page, "Save draft").click();
  await expect(page.getByText(/^Draft saved\./)).toBeVisible();
  const { id: mediaId } = storedImage(alt);

  /** As if the owner had pasted the image: the same request that the editor sends. */
  const publish = (area: string, body: object) =>
    page.evaluate(
      async ([path, text]) => {
        const response = await fetch(path, { method: "POST", body: text });
        return ((await response.json()) as { message?: string }).message ?? "";
      },
      [`/admin/${area}/request`, JSON.stringify(body)] as const,
    );
  const image = { type: "image", attrs: { mediaId, alt: "E2E", decorative: false } };
  const body = { type: "doc", content: [image] };
  const opened = () =>
    queryRows<{ id: string }>("select id from public.revisions order by saved_at desc limit 1")[0]?.id;

  const slug = pageAddress("secret");
  const pageId = await addPage(page, "E2E secret page", slug);
  const section = {
    id: randomUUID(),
    type: "text",
    version: 1,
    hidden: false,
    theme: "light",
    arrangement: "above",
    content: { heading: "E2E", body },
  };
  const onPage = await publish("pages", {
    do: "publish",
    id: pageId,
    opened: opened(),
    page: { title: "E2E secret page", searchTitle: "", searchDescription: "", sections: [section] },
  });
  expect(onPage).toContain(`also used in exclusive research: “${secret}”`);
  expect(await status(visitor, `/${slug}`)).toBe(404);

  const openSlug = address("open");
  const itemId = await addItem(page, "E2E open article", openSlug, "/admin/research/new?kind=article");
  const inArticle = await publish("research", {
    do: "publish",
    id: itemId,
    opened: opened(),
    item: {
      title: "E2E open article",
      summary: "E2E",
      date: "2020-01-31",
      category: "",
      tags: [],
      cover: null,
      titleNe: "",
      summaryNe: "",
      fileId: null,
      body,
      bodyNe: null,
    },
  });
  expect(inArticle).toContain(`also used in exclusive research: “${secret}”`);
  expect(await status(visitor, `/insights/${openSlug}`)).toBe(404);
  expect(await status(visitor, `/files/${mediaId}`)).toBe(404);
  expect(storedImage(alt).visibility).toBe("private");
});

test("robots.txt points to the sitemap and names no private area", async ({ request }) => {
  const text = await (await request.get("/robots.txt")).text();
  expect(text).toContain("Sitemap: https://emergentinvestment.com/sitemap.xml");
  expect(text).not.toMatch(/admin|investors|portal/);
});
