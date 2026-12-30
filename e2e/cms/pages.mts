import { randomUUID } from "node:crypto";
import { type Browser, expect, type Page } from "@playwright/test";
import { lit, queryRows, runSql } from "../../scripts/local-supabase.mts";
import { createPerson, heading, ownerPage, type Person, removePeople } from "../accounts/people.mts";
import { change, made, record, sqlList } from "../made.mts";

/* What the browser tests of the page editor share. */

/** A new address, on the list of what to delete afterwards. */
export const address = (name: string) =>
  record("pages", `e2e-${name}-${randomUUID().slice(0, 8)}`);

/** Deletes the pages at addresses that these tests made up, and no others. */
export function removePages(): void {
  runSql(`delete from public.pages where slug in (${sqlList(made().pages)});`);
  change({ pages: [] });
}

const storedMenu = () =>
  queryRows<{ value: unknown }>("select value from public.site_settings where key = 'menu'")[0]
    ?.value;

export function setMenu(value: unknown): void {
  runSql(`
    update public.site_settings set value = ${lit(JSON.stringify(value))} where key = 'menu';
  `);
}

/** Call it before changing the menu. A run that was stopped may have left an older one. */
export function keepMenu(): void {
  restoreMenu();
  change({ menu: storedMenu() });
}

export function restoreMenu(): void {
  const { menu } = made();
  if (!menu) return;
  setMenu(menu);
  change({ menu: undefined });
}

/**
 * Deletes what the tests made, then refreshes the site: every stored page shows
 * the menu, and would go on linking to pages that are gone.
 */
export async function cleanUp(browser: Browser): Promise<void> {
  const { pages } = made();
  removePages();
  restoreMenu();
  const { page } = await newOwner(browser);
  await refreshSite(page);
  await expect
    .poll(async () => {
      const text = await (await page.request.get("/")).text();
      return pages.filter((slug) => text.includes(slug));
    })
    .toEqual([]);
  await page.context().close();
  await removePeople();
}

export async function refreshSite(owner: Page): Promise<void> {
  const status = await owner.evaluate(async () => {
    const body = JSON.stringify({ do: "refresh" });
    return (await fetch("/admin/pages/request", { method: "POST", body })).status;
  });
  expect(status).toBe(200);
}

/** The links of the public menu that can be seen at this width. */
export const menuLinks = (page: Page) =>
  page.getByRole("navigation", { name: "Main" }).getByRole("link");
export const menuLink = (page: Page, name: string) =>
  page.getByRole("navigation", { name: "Main" }).getByRole("link", { name, exact: true });

export async function newOwner(browser: Browser): Promise<{ person: Person; page: Page }> {
  const person = await createPerson("owner");
  return { person, page: await ownerPage(browser, person) };
}

export const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

/** Adds a page through the site and returns its id. */
export async function addPage(page: Page, title: string, slug: string): Promise<string> {
  await page.goto("/admin/pages/new");
  await page.getByLabel("Title").fill(title);
  await page.getByLabel("Address").fill(slug);
  await button(page, "Add page").click();
  await expect(heading(page, `Edit: ${title}`)).toBeVisible();
  await expect(button(page, "Save draft")).toBeEnabled();
  return new URL(page.url()).pathname.split("/").at(-1) ?? "";
}

export async function addLargeHeading(page: Page, text: string): Promise<void> {
  await button(page, "Add “Large heading”").click();
  await page.getByLabel("Heading", { exact: true }).last().fill(text);
}

export const saved = (page: Page) => page.getByText("Draft saved. Visitors do not see it until you publish.");
export const upToDate = (page: Page) => page.getByText("The site is up to date.");
export const sectionTitles = (page: Page) => page.getByRole("heading", { level: 3, name: /^\d+\. / });
/** The text of the newest saved version. Fails when there is none. */
export function newestContent(id: string): string {
  const content = versions(id).at(-1)?.content;
  if (!content) throw new Error("This page has no saved version.");
  return content;
}
export const versions = (id: string) =>
  queryRows<{ content: string; published: boolean }>(`
    select content::text as content, published_at is not null as published
    from public.revisions where page_id = ${lit(id)} order by number
  `);
