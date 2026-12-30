import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { adminClient, lit, queryRows, runSql } from "../../scripts/local-supabase.mts";
import {
  createPerson,
  investorPage,
  newVisitor,
  removePeople,
} from "../accounts/people.mts";
import { addPage, address, button, cleanUp, keepMenu, newOwner, removePages, upToDate } from "../cms/pages.mts";
import { media, removeImages } from "../cms/stored-images.mts";
import { address as itemAddress, addItem, removeResearch, upload } from "../research/items.mts";
import { record } from "../made.mts";
import { keepSettings, restoreSettings } from "./settings.mts";

const clear = async () => {
  await removeResearch();
  removePages();
  await removeImages();
  await removePeople();
};
test.beforeAll(async () => {
  await clear();
  keepMenu();
  keepSettings("company", "social", "footer", "portal", "logo");
});
test.afterAll(async ({ browser }) => {
  restoreSettings();
  await clear();
  await cleanUp(browser);
});

const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);
const mark = () => randomUUID().slice(0, 8);

test("settings reach the public site and the portal, and an old screen changes nothing", async ({ browser }) => {
  const { page } = await newOwner(browser);
  const visitor = await newVisitor(browser);
  const investor = await investorPage(browser, await createPerson("investor"));
  const [note, welcome, late] = [`E2E note ${mark()}`, `E2E welcome ${mark()}`, `E2E late ${mark()}`];
  await page.goto("/admin/settings");
  const old = await page.context().newPage();
  await old.goto("/admin/settings");

  await page.getByLabel("Line in the footer").fill(note);
  await button(page, "Save: Footer").click();
  await expect(upToDate(page)).toBeVisible();
  await visitor.goto("/");
  await expect(visitor.getByRole("contentinfo")).toContainText(note);
  await visitor.goto("/insights");
  await expect(visitor.getByRole("contentinfo")).toContainText(note);

  await old.getByLabel("Line in the footer").fill(late);
  await button(old, "Save: Footer").click();
  await expect(old.getByText(/^Nothing was saved: this was changed somewhere else/)).toBeVisible();
  await expect(old.getByLabel("Line in the footer")).toHaveValue(late);

  await page.getByLabel("Instagram").fill("javascript:alert(1)");
  await button(page, "Save: Social links").click();
  await expect(page.getByLabel("Instagram")).toHaveAttribute("aria-invalid", "true");
  await expect(visitor.getByRole("link", { name: "Instagram (new tab)" })).toHaveCount(0);
  await page.getByLabel("Instagram").fill("https://example.com/e2e");
  await button(page, "Save: Social links").click();
  await expect(page.getByLabel("Instagram")).not.toHaveAttribute("aria-invalid", "true");
  await expect(upToDate(page)).toHaveCount(2);
  await visitor.reload();
  await expect(visitor.getByRole("link", { name: "Instagram (new tab)" })).toHaveAttribute(
    "href",
    "https://example.com/e2e",
  );

  await page.getByLabel("Welcome text", { exact: true }).fill(welcome);
  await button(page, "Save: Welcome text of the portal").click();
  await expect(page.getByText("Saved.").first()).toBeVisible();
  await expect(async () => {
    await investor.reload();
    await expect(investor.getByText(welcome)).toBeVisible({ timeout: 1000 });
  }).toPass();
  // Nothing of it is on a public page.
  for (const path of ["/", "/login", "/insights"]) {
    expect(await (await visitor.request.get(path)).text()).not.toContain(welcome);
  }

  await page.goto("/admin/dashboard/activity?about=site");
  await expect(page.getByRole("cell", { name: "Welcome text of the portal" }).first()).toBeVisible();
  await expect(page.getByRole("cell", { name: "Page added", exact: true })).toHaveCount(0);
});

test("newest PDFs on a page: one that becomes exclusive is gone at once", async ({ browser }) => {
  const { page } = await newOwner(browser);
  const visitor = await newVisitor(browser);
  const [title, slug] = [`E2E newest ${mark()}`, address("newest")];
  const itemSlug = itemAddress("newest");
  const id = await addItem(page, title, itemSlug);
  await page.getByLabel("Summary", { exact: true }).fill("E2E summary");
  // Tomorrow would not be public, and the newest comes first.
  await page.getByLabel("Date", { exact: true }).fill(new Date().toISOString().slice(0, 10));
  await upload(page, "E2E newest PDF");
  await button(page, "Publish").click();
  await expect(page.getByText("Published. Visitors can see it now.")).toBeVisible();

  await addPage(page, "E2E page of the newest", slug);
  await button(page, "Add “Newest PDFs”").click();
  await page.getByLabel("Heading", { exact: true }).fill("E2E newest PDFs");
  await page.getByLabel("How many").selectOption("10");
  await button(page, "Publish").click();
  await expect(upToDate(page)).toBeVisible();

  await visitor.goto(`/${slug}`);
  const link = visitor.getByRole("main").getByRole("link", { name: title, exact: true });
  await expect(link).toHaveAttribute("href", `/documents/${itemSlug}`);
  // The stored page itself never has the title.
  expect(await (await visitor.request.get(`/${slug}`)).text()).not.toContain(title);

  await page.goto(`/admin/research/${id}/settings`);
  await page.locator("#move-confirmed").check();
  await button(page, "Make exclusive").click();
  await expect(page.getByText(/^It is exclusive now, as a draft/)).toBeVisible();
  await visitor.reload();
  await expect(visitor.getByRole("heading", { name: "E2E newest PDFs" })).toBeVisible();
  await visitor.waitForLoadState("networkidle");
  await expect(visitor.getByText(title)).toHaveCount(0);
});

test("the images screen finds an image and deletes only one that is not used", async ({ browser }) => {
  const { page } = await newOwner(browser);
  const [alt, slug] = [record("images", `E2E image ${mark()}`), address("with-image")];
  const path = `${randomUUID()}.png`;
  const put = await adminClient().storage.from("private-files").upload(path, png, { contentType: "image/png" });
  expect(put.error).toBeNull();
  runSql(`
    insert into public.media (path, alt, mime_type, width, height)
    values (${lit(path)}, ${lit(alt)}, 'image/png', 1, 1);
    insert into public.pages (slug, title, in_menu, sections)
    select ${lit(slug)}, 'E2E page with an image', false,
      jsonb_build_array(jsonb_build_object('image', jsonb_build_object('mediaId', id)))
    from public.media where alt = ${lit(alt)};
  `);
  await page.goto("/admin/media");
  await page.getByLabel("Search descriptions and titles").fill(alt);
  await button(page, "Search").click();
  const card = page.getByRole("listitem").filter({ hasText: alt });
  await expect(card.getByRole("link", { name: "E2E page with an image" })).toBeVisible();
  await expect(card.getByRole("button")).toHaveCount(0);

  // It becomes used while an older screen still offers to delete it.
  runSql(`update public.pages set sections = '[]' where slug = ${lit(slug)};`);
  await page.reload();
  await expect(card).toContainText("Not used.");
  runSql(`
    update public.pages set sections = jsonb_build_array(jsonb_build_object('mediaId', m.id))
    from public.media m where m.alt = ${lit(alt)} and slug = ${lit(slug)};
  `);
  page.once("dialog", (dialog) => void dialog.accept());
  await card.getByRole("button", { name: /^Delete the image/ }).click();
  await expect(card.getByText(/^This image is in use/)).toBeVisible();
  expect(media(alt)).toHaveLength(1);
  runSql(`update public.pages set sections = '[]' where slug = ${lit(slug)};`);
  page.once("dialog", (dialog) => void dialog.accept());
  await card.getByRole("button", { name: /^Delete the image/ }).click();
  await expect(card).toHaveCount(0);
  expect(media(alt)).toEqual([]);
});

test("the footer links to the privacy page only while it is on the site", async ({ browser }) => {
  const visitor = await newVisitor(browser);
  const link = visitor.getByRole("contentinfo").getByRole("link", { name: "Privacy" });
  // A page of the person who runs these tests: a live one is left alone.
  const live = "slug = 'privacy' and status = 'published'";
  const isLive = queryRows(`select id from public.pages where ${live}`).length > 0;
  try {
    // The live text of a draft is empty, so its placeholder is never shown.
    if (!isLive) {
      await visitor.goto("/insights");
      await expect(link).toHaveCount(0);
      runSql("update public.pages set status = 'published', published_at = now() where slug = 'privacy';");
    }
    await visitor.goto("/insights");
    await expect(link).toHaveAttribute("href", "/privacy");
  } finally {
    if (!isLive) {
      runSql("update public.pages set status = 'draft', published_at = null where slug = 'privacy';");
    }
  }
});

test("the new owner screens open for nobody else", async ({ browser }) => {
  const visitor = await newVisitor(browser);
  const investor = await investorPage(browser, await createPerson("investor"));
  for (const path of ["messages", "settings", "media", "activity"]) {
    for (const who of [visitor, investor]) {
      const text = await (await who.request.get(`/admin/${path}`)).text();
      for (const words of ["What people sent with", "Company details", "Every image of the site", "What was changed, when"]) {
        expect(text, path).not.toContain(words);
      }
    }
  }
  const data = { group: "footer", opened: "2001-01-01T00:00:00Z", value: { note: "E2E" } };
  for (const who of [visitor, investor]) {
    const answer = await who.request.post("/admin/settings/request", {
      data,
      headers: { origin: "http://localhost:3000" },
    });
    expect([401, 403]).toContain(answer.status());
  }
});
