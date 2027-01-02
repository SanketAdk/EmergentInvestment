import { randomUUID } from "node:crypto";
import { expect, type Page, test } from "@playwright/test";
import { lit, runSql } from "../../scripts/local-supabase.mts";
import { createPerson, investorPage, newVisitor, removePeople } from "../accounts/people.mts";
import { addPage, address as pageAddress, button, newOwner, removePages } from "../cms/pages.mts";
import { addItem, address, removeResearch, upload } from "../research/items.mts";

/*
 * The same simple rules for every screen, at the narrowest phone and on a wide
 * screen. A new screen belongs in one of the lists below.
 */

const clear = async () => {
  await removeResearch();
  removePages();
  await removePeople();
};
test.beforeAll(clear);
test.afterAll(clear);

/** Runs in the browser. Answers what is wrong, in words. */
function findProblems(): string[] {
  const problems: string[] = [];
  const seen = (element: Element) => {
    const { width, height } = element.getBoundingClientRect();
    return width > 1 && height > 1 && getComputedStyle(element).visibility !== "hidden" &&
      element.closest('[aria-hidden="true"]') === null;
  };
  const say = (element: Element) => element.outerHTML.slice(0, 140);
  const all = (selector: string) => [...document.querySelectorAll(selector)];

  if (!document.documentElement.lang) problems.push("the page has no language");
  if (!document.title) problems.push("the page has no title");
  if (all("main").length !== 1) problems.push("there is not exactly one main part");
  if (all("h1").length !== 1) problems.push(`there are ${all("h1").length} main headings`);
  let last = 0;
  for (const heading of all("h1, h2, h3, h4, h5, h6").filter(seen)) {
    const level = Number(heading.tagName[1]);
    if (last > 0 && level > last + 1) problems.push(`a heading skips a level: ${say(heading)}`);
    last = level;
    // Words squeezed into a column of letters.
    const { width, height } = heading.getBoundingClientRect();
    if ((heading.textContent ?? "").trim().length > 3 && height > width * 3) {
      problems.push(`a heading is squeezed: ${say(heading)}`);
    }
  }
  const ids = all("[id]").map(({ id }) => id);
  for (const id of new Set(ids.filter((id, index) => ids.indexOf(id) !== index))) {
    problems.push(`two things have the id ${id}`);
  }
  for (const image of all("img:not([alt])")) problems.push(`an image has no alt: ${say(image)}`);

  const nameOf = (element: Element) =>
    element.getAttribute("aria-label") ||
    (element.getAttribute("aria-labelledby") ?? "")
      .split(" ")
      .map((id) => document.getElementById(id)?.textContent ?? "")
      .join("") ||
    ("labels" in element ? [...((element.labels as NodeList | null) ?? [])].map((label) => label.textContent).join("") : "") ||
    (element.matches("a, button, summary")
      ? (element.textContent ?? "") + [...element.querySelectorAll("img")].map(({ alt }) => alt).join("")
      : "");
  for (const element of all("a[href], button, summary, input:not([type=hidden]), select, textarea, iframe").filter(seen)) {
    const name = element.matches("iframe") ? element.getAttribute("title") : nameOf(element);
    if (!name?.trim()) problems.push(`it has no name: ${say(element)}`);
    // WCAG 2.5.8. Links inside a sentence are left out, as the rule says.
    const { width, height } = element.getBoundingClientRect();
    const isInText = element.matches("a") && getComputedStyle(element).display === "inline";
    if (!isInText && Math.min(width, height) < 24) problems.push(`it is too small to press: ${say(element)}`);
  }

  const numbers = (color: string) => (color.match(/[\d.]+/g) ?? []).map(Number);
  const light = (color: string) => {
    const [r = 0, g = 0, b = 0] = numbers(color).map((value) => {
      const part = value / 255;
      return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const behind = (element: Element | null): string => {
    for (let at = element; at; at = at.parentElement) {
      const color = getComputedStyle(at).backgroundColor;
      if (numbers(color)[3] !== 0) return color;
    }
    return "rgb(255, 255, 255)";
  };
  const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (texts.nextNode()) {
    const parent = texts.currentNode.parentElement;
    if (!parent || !texts.currentNode.textContent?.trim() || !seen(parent)) continue;
    // Something switched off may be pale.
    if (parent.closest("script, style, :disabled")) continue;
    const [a, b] = [light(getComputedStyle(parent).color), light(behind(parent))].sort((x, y) => y - x);
    const contrast = ((a ?? 0) + 0.05) / ((b ?? 0) + 0.05);
    if (contrast < 4.5) problems.push(`contrast ${contrast.toFixed(1)}: ${say(parent)}`);
  }

  const { scrollWidth, clientWidth } = document.documentElement;
  if (scrollWidth > clientWidth) problems.push(`it scrolls sideways by ${scrollWidth - clientWidth}`);
  return problems;
}

/** With SCREENSHOTS set to a folder, a picture of each whole screen is kept there. */
async function picture(page: Page, path: string, width: number): Promise<void> {
  const folder = process.env.SCREENSHOTS;
  if (!folder) return;
  const name = path.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, "id").replace(/-[0-9a-f]{8}\b/g, "").replaceAll("/", "_").slice(1) || "home";
  await page.screenshot({ path: `${folder}/${name}-${width}.png`, fullPage: true });
}

/** Articles of several years, one with a very long title and one in Nepali. */
function addArticles(mark: string): string {
  const paragraph = (text: string) => ({ type: "paragraph", content: [{ type: "text", text }] });
  const body = JSON.stringify({
    type: "doc",
    content: [
      ...Array.from({ length: 4 }, () => paragraph("TEST words. ".repeat(40))),
      { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "TEST heading" }] },
      paragraph("TEST words. ".repeat(60)),
    ],
  });
  const slugs = [2020, 2020, 2019, 2018].map((year, index) => {
    const slug = address("article");
    const title = [`E2E article ${mark}`, `E2E ${"long title ".repeat(12)}`, `परीक्षण लेख ${mark}`, `E2E old ${mark}`][index] ?? "";
    runSql(`insert into public.publications (slug, kind, visibility, status, title, summary, category, body, published_at)
      values (${lit(slug)}, 'article', 'public', 'published', ${lit(title)}, 'E2E summary of one paragraph.', 'E2E category',
        ${lit(body)}::jsonb, '${year}-0${index + 2}-10T00:00:00Z');`);
    return slug;
  });
  return slugs[0] ?? "";
}

async function check(page: Page, paths: readonly string[], isPrivate: boolean): Promise<void> {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(`${page.url()}: ${message.text()}`);
  });
  page.on("pageerror", (error) => errors.push(`${page.url()}: ${error.message}`));
  for (const path of paths) {
    // Loaded small and loaded large, then made wider step by step, as in a real window.
    for (const [first, ...wider] of [[320, 375, 720, 768], [1440, 1024, 1920]] as const) {
      await page.setViewportSize({ width: first, height: 900 });
      const response = await page.goto(path, { waitUntil: "networkidle" });
      // A screen that only says "Page not found" must not count as checked.
      expect.soft(response?.status(), path).toBe(path.includes("no-such") ? 404 : 200);
      expect.soft(await page.evaluate(findProblems), `${path} at ${first}`).toEqual([]);
      const kept = response?.headers()["cache-control"] ?? "";
      if (isPrivate) expect.soft(kept, path).toContain("no-store");
      else expect.soft(response?.headers()["set-cookie"], path).toBeUndefined();
      if (first === 1440) await picture(page, path, first);
      for (const width of wider) {
        await page.setViewportSize({ width, height: 900 });
        // 720 is a window of 1440 at a zoom of 200 percent.
        expect.soft(await page.evaluate(findProblems), `${path} at ${width}`).toEqual([]);
        if (width === 375) await picture(page, path, width);
      }
    }
  }
  // Also anything that the security policy blocked. A missing page answers 404 on purpose.
  expect.soft(errors.filter((text) => !text.includes("status of 404"))).toEqual([]);
}

test("every screen: names, headings, contrast, sizes, and nothing private is stored", async ({ browser }) => {
  test.setTimeout(480_000);
  const { page: owner } = await newOwner(browser);
  const investor = await createPerson("investor");
  const employee = await createPerson("employee");
  const mark = randomUUID().slice(0, 8);

  const open = address("open");
  const id = await addItem(owner, `E2E open ${mark}`, open);
  await owner.getByLabel("Summary", { exact: true }).fill("E2E summary");
  await owner.getByLabel("Date", { exact: true }).fill("2020-01-31");
  await upload(owner, "E2E PDF");
  await button(owner, "Publish").click();
  await expect(owner.getByText("Published. Visitors can see it now.")).toBeVisible();
  const page = await addPage(owner, `E2E screens ${mark}`, pageAddress("screens"));

  const article = addArticles(mark);
  await check(
    await newVisitor(browser),
    ["/", "/insights", `/insights/${article}`, "/documents", `/documents/${open}`, "/no-such-page"],
    false,
  );
  await check(await newVisitor(browser), ["/login", "/admin", "/investors", "/admin/forgotten"], true);
  await check(
    await investorPage(browser, investor),
    ["/portal", `/portal/research/${open}`, "/portal/account", "/portal/research/no-such-item"],
    true,
  );
  await check(
    owner,
    [
      "/admin", "/admin/account", "/admin/pages", "/admin/pages/new", `/admin/pages/${page}`,
      `/admin/pages/${page}/settings`, `/admin/pages/${page}/history`, `/admin/pages/${page}/preview`,
      "/admin/menu", "/admin/messages", "/admin/settings", "/admin/media",
      "/admin/dashboard", "/admin/dashboard/logins", "/admin/dashboard/activity",
      "/admin/staff", "/admin/staff/new", `/admin/staff/${employee.id}`,
      "/admin/research", "/admin/research/new", `/admin/research/${id}`, `/admin/research/${id}/settings`,
      `/admin/research/${id}/history`, `/admin/research/${id}/preview`,
      "/investors", "/investors/new", `/investors/${investor.id}`, "/investors/research", "/investors/research/new",
      "/investors/copies", "/investors/copies?number=ABCD-2345",
    ],
    true,
  );
});
