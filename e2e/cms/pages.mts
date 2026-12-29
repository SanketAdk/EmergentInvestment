import { randomUUID } from "node:crypto";
import { type Browser, expect, type Page } from "@playwright/test";
import { lit, queryRows, runSql } from "../../scripts/local-supabase.mts";
import { createPerson, heading, ownerPage, type Person } from "../accounts/people.mts";

/* What the browser tests of the page editor share. */

export const address = (name: string) => `e2e-${name}-${randomUUID().slice(0, 8)}`;
export const removePages = () => void runSql("delete from public.pages where slug like 'e2e-%';");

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
