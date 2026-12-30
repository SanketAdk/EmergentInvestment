import { randomUUID } from "node:crypto";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { lit, runSql } from "../../scripts/local-supabase.mts";
import { heading, loggedActions, newVisitor, removePeople } from "../accounts/people.mts";
import {
  addLargeHeading,
  addPage,
  address,
  button,
  cleanUp,
  keepMenu,
  menuLink,
  menuLinks,
  newOwner,
  removePages,
  setMenu,
  upToDate,
} from "./pages.mts";

// The menu may also hold links of the person who runs these tests. So each test
// looks at its own links only, and the menu is put back at the end.
test.beforeAll(async () => {
  removePages();
  await removePeople();
  keepMenu();
});
test.afterAll(({ browser }) => cleanUp(browser));

const mark = () => randomUUID().slice(0, 8);

async function publishPage(page: Page, title: string, slug: string): Promise<string> {
  const id = await addPage(page, title, slug);
  await addLargeHeading(page, title);
  await button(page, "Publish").click();
  await expect(upToDate(page)).toBeVisible();
  return id;
}

const openMenuScreen = async (page: Page) => {
  await page.goto("/admin/menu");
  await expect(heading(page, "Menu")).toBeVisible();
  await expect(button(page, "Save the menu")).toBeEnabled();
};
/** The card of one link on the menu screen. */
const card = (page: Page, name: string): Locator =>
  page.getByRole("listitem", { name: new RegExp(`^Link \\d+: ${name}$`) });

test("the whole journey: write, preview, publish, open from the menu, restore", async ({ browser }) => {
  const { page } = await newOwner(browser);
  const visitor = await newVisitor(browser);
  const title = `E2E journey ${mark()}`;
  const slug = address("journey");
  const id = await addPage(page, title, slug);
  await addLargeHeading(page, "E2E version one");
  await expect(page.getByText("In the menu once it is published")).toBeVisible();

  await button(page, "Preview").click();
  await expect(heading(page, `Preview: ${title}`)).toBeVisible();
  const frame = page.frameLocator("iframe");
  await expect(frame.getByRole("heading", { level: 1 })).toHaveText("E2E version one");
  await visitor.goto("/");
  await expect(menuLink(visitor, title)).toHaveCount(0);

  await page.goto(`/admin/pages/${id}`);
  await button(page, "Publish").click();
  await expect(upToDate(page)).toBeVisible();
  await expect(page.getByText("In the menu", { exact: true })).toBeVisible();

  // Signed out: from the home page, through the menu, to the page.
  await visitor.reload();
  await menuLink(visitor, title).click();
  await expect(visitor).toHaveURL(`/${slug}`);
  await expect(visitor.getByRole("heading", { level: 1 })).toHaveText("E2E version one");
  await expect(menuLink(visitor, title)).toHaveAttribute("aria-current", "page");
  await expect(menuLinks(visitor).last()).toHaveAttribute("href", "/login");
  await expect(menuLinks(visitor).last()).not.toHaveAttribute("aria-current", "page");

  await button(page, "Edit section 1").click();
  await page.getByLabel("Heading", { exact: true }).fill("E2E version two");
  await button(page, "Publish").click();
  await expect(upToDate(page)).toBeVisible();
  await visitor.reload();
  await expect(visitor.getByRole("heading", { level: 1 })).toHaveText("E2E version two");

  // The newest version has no button, so the first button is for version one.
  await page.getByRole("link", { name: "History" }).click();
  await page.getByRole("button", { name: /^Restore the version of/ }).first().click();
  await page.getByRole("link", { name: "Open it in the editor" }).click();
  await expect(page.getByLabel("Heading", { exact: true })).toHaveValue("E2E version one");
  await visitor.reload();
  await expect(visitor.getByRole("heading", { level: 1 })).toHaveText("E2E version two");
  await button(page, "Publish").click();
  await expect(upToDate(page)).toBeVisible();
  await visitor.reload();
  await expect(visitor.getByRole("heading", { level: 1 })).toHaveText("E2E version one");
});

test("the link follows its page: hidden, shown, moved, unticked and deleted", async ({ browser }) => {
  const { page } = await newOwner(browser);
  const visitor = await newVisitor(browser);
  const title = `E2E follow ${mark()}`;
  const slug = address("follow");
  const moved = address("followed");
  const id = await publishPage(page, title, slug);
  const link = menuLink(visitor, title);
  await visitor.goto("/");
  await expect(link).toHaveAttribute("href", `/${slug}`);

  await page.goto("/admin/pages");
  await button(page, `Hide ${title}`).click();
  await expect(upToDate(page)).toBeVisible();
  await visitor.reload();
  await expect(link).toHaveCount(0);
  // "Page not found" has the menu too, and it is refreshed as well.
  expect((await visitor.goto(`/${slug}`))?.status()).toBe(404);
  await expect(heading(visitor, "Page not found")).toBeVisible();
  await expect(menuLinks(visitor).last()).toHaveAttribute("href", "/login");
  await expect(link).toHaveCount(0);

  await button(page, `Show ${title}`).click();
  await expect(page.getByText(`Visitors can see “${title}” again.`)).toBeVisible();
  await expect(upToDate(page)).toBeVisible();
  await visitor.goto("/");
  await expect(link).toBeVisible();

  // From the editor to the box.
  await page.goto(`/admin/pages/${id}`);
  await page.getByRole("link", { name: "Change whether this page is in the menu" }).click();
  await page.getByLabel("Address", { exact: true }).fill(moved);
  await page.getByLabel(/^I understand that old links/).check();
  await button(page, "Change address").click();
  await expect(upToDate(page)).toBeVisible();
  await visitor.reload();
  await expect(link).toHaveAttribute("href", `/${moved}`);

  const box = page.getByLabel("Show in the menu", { exact: true });
  // The box changes only after the server has answered, so check() would be too early.
  await box.click();
  await expect(page.getByText(`“${title}” is not in the menu.`)).toBeVisible();
  await expect(box).not.toBeChecked();
  await expect(upToDate(page)).toHaveCount(2);
  await visitor.reload();
  await expect(link).toHaveCount(0);
  expect((await visitor.goto(`/${moved}`))?.status()).toBe(200);
  await page.goto(`/admin/pages/${id}`);
  await expect(page.getByText("Not in the menu", { exact: true })).toBeVisible();

  await page.goto(`/admin/pages/${id}/settings`);
  await expect(box).toBeEnabled();
  await box.click();
  await expect(page.getByText(`“${title}” is in the menu.`)).toBeVisible();
  await expect(upToDate(page)).toBeVisible();
  await visitor.goto("/");
  await expect(link).toBeVisible();

  await page.getByLabel("Type the title of the page to delete it").fill(title);
  await button(page, "Delete for good").click();
  await expect(page.getByText(`“${title}” is deleted.`)).toBeVisible();
  await expect(upToDate(page)).toBeVisible();
  await visitor.reload();
  await expect(link).toHaveCount(0);
  expect(loggedActions(id)).toEqual([
    "page.added",
    "page.published",
    "page.hidden",
    "page.shown",
    "page.address-changed",
    "page.removed-from-menu",
    "page.added-to-menu",
    "page.deleted",
  ]);
});

test("a page that is not ticked stays out of the menu when it is published", async ({ browser }) => {
  const { page } = await newOwner(browser);
  const title = `E2E unticked ${mark()}`;
  const slug = address("unticked");
  await page.goto("/admin/pages/new");
  await page.getByLabel("Title").fill(title);
  await page.getByLabel("Address").fill(slug);
  await page.getByLabel("Show in the menu when it is published").uncheck();
  await button(page, "Add page").click();
  await expect(page.getByText("Not in the menu", { exact: true })).toBeVisible();
  await addLargeHeading(page, title);
  await button(page, "Publish").click();
  await expect(upToDate(page)).toBeVisible();
  const visitor = await newVisitor(browser);
  expect((await visitor.goto(`/${slug}`))?.status()).toBe(200);
  await expect(menuLink(visitor, title)).toHaveCount(0);
});

test("the owner changes the order and labels, and adds and removes links", async ({ browser }) => {
  const { page } = await newOwner(browser);
  const visitor = await newVisitor(browser);
  const [first, second] = [`E2E first ${mark()}`, `E2E second ${mark()}`];
  const [label, web] = [`E2E label ${mark()}`, `E2E web ${mark()}`];
  const slug = address("first");
  await publishPage(page, first, slug);
  await publishPage(page, second, address("second"));
  const mine = [first, second, label, web];
  const shown = async () =>
    (await menuLinks(visitor).allTextContents()).filter((text) => mine.includes(text));
  await visitor.goto("/");
  // Both are new, so they are last, in the order in which they were made.
  expect(await shown()).toEqual([first, second]);

  await openMenuScreen(page);
  const late = await page.context().newPage();
  await openMenuScreen(late);

  await button(page, `Up: move ${second}`).click();
  await expect(button(page, `Up: move ${second}`)).toBeFocused();
  await card(page, second).getByLabel("Label").fill(label);
  await button(page, "Add a web link").click();
  await expect(card(page, "New web link").getByLabel("Label")).toBeFocused();
  await card(page, "New web link").getByLabel("Label").fill(web);
  const href = card(page, web).getByLabel("Address");
  for (const refused of ["javascript:alert(1)", "//evil.example.com", "http://example.com", "example.com"]) {
    await href.fill(refused);
    await button(page, "Save the menu").click();
    await expect(page.getByText("The menu was not saved.")).toBeVisible();
    await expect(href, refused).toBeFocused();
    await expect(href, refused).toHaveAttribute("aria-invalid", "true");
  }
  // The page has a tick box for this.
  await href.fill(`/${slug}`);
  await button(page, "Save the menu").click();
  await expect(page.getByText(/^Error: This is one of your pages/)).toBeVisible();
  // A built-in address, which has no page yet.
  await href.fill("/research");
  await page.getByLabel("Label of the login link").fill("");
  await button(page, "Save the menu").click();
  await expect(page.getByLabel("Label of the login link")).toBeFocused();
  await page.getByLabel("Label of the login link").fill("E2E Login");
  await button(page, "Save the menu").click();
  await expect(upToDate(page)).toBeVisible();
  await expect(page.getByText("Everything is saved.")).toBeVisible();

  await visitor.reload();
  expect(await shown()).toEqual([label, first, web]);
  await expect(menuLink(visitor, web)).toHaveAttribute("href", "/research");
  await expect(menuLinks(visitor).last()).toHaveText("E2E Login");
  await expect(menuLinks(visitor).last()).toHaveAttribute("href", "/login");

  // The other tab started from the older menu.
  await late.getByLabel("Label of the login link").fill("E2E Late");
  await button(late, "Save the menu").click();
  await expect(late.getByText(/^The menu was saved somewhere else/)).toBeVisible();
  await expect(late.getByLabel("Label of the login link")).toHaveValue("E2E Late");

  // The page stays when its link is removed. A second save from the same screen works.
  await button(page, `Remove ${label} from the menu`).click();
  await button(page, `Remove ${web} from the menu`).click();
  await expect(page.getByText("You have changes that are not saved.")).toBeVisible();
  await button(page, "Save the menu").click();
  await expect(page.getByText("Everything is saved.")).toBeVisible();
  await expect(upToDate(page)).toBeVisible();
  await visitor.reload();
  expect(await shown()).toEqual([first]);
  await page.goto("/admin/pages");
  await expect(page.getByRole("heading", { name: second })).toBeVisible();
});

test("the server refuses unsafe links too, whatever the screen allows", async ({ browser }) => {
  const { page } = await newOwner(browser);
  const ask = (href: string) =>
    page.evaluate(async (address) => {
      const items = [{ kind: "link", label: "E2E", href: address }];
      const menu = { items, login: "E2E", removed: [] };
      const response = await fetch("/admin/pages/request", {
        method: "POST",
        body: JSON.stringify({ do: "menu", opened: "2001-01-01T00:00:00Z", menu }),
      });
      return { status: response.status, reply: (await response.json()) as object };
    }, href);
  for (const href of ["javascript:alert(1)", "//evil.example.com", "http://example.com", "/admin"]) {
    const { status, reply } = await ask(href);
    expect(status, href).toBe(422);
    expect(reply, href).toMatchObject({ result: "problems", problems: { "0.href": expect.any(String) } });
  }
  // A good link gets past that check, and is refused only because the menu is newer.
  expect((await ask("https://example.com")).reply).toMatchObject({ result: "failed" });
});

test("eight links with long labels stay tidy at every width", async ({ page }) => {
  const labels = Array.from({ length: 8 }, (_, index) =>
    index % 2 ? `E2E short ${index}` : `E2E ${index} a label of forty characters long`.padEnd(40, "x"),
  );
  setMenu({
    items: labels.map((label, index) => ({ kind: "link", label, href: `https://example.com/${index}` })),
    login: "Investor Login",
  });
  // A new address, so its page is made now, with this menu.
  const slug = address("wide");
  runSql(`
    insert into public.pages (slug, title, in_menu, status, published_at)
    values (${lit(slug)}, 'E2E wide', false, 'published', now());
  `);
  const login = menuLink(page, "Investor Login");
  const summary = page.getByRole("navigation", { name: "Main" }).locator("summary");

  for (const width of [375, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`/${slug}`);
    const isNarrow = width < 1024;
    await expect(summary).toBeVisible({ visible: isNarrow });
    if (isNarrow) {
      await expect(login).toBeHidden();
      await summary.focus();
      await page.keyboard.press("Enter");
    }
    await expect(login).toBeVisible();
    await expect(menuLinks(page).last()).toHaveText("Investor Login");
    for (const label of labels) await expect(menuLink(page, label)).toBeVisible();

    const boxes = await menuLinks(page).evaluateAll((links) =>
      links.map((link) => {
        const { left, right, top, bottom } = link.getBoundingClientRect();
        return { left, right, top, bottom };
      }),
    );
    boxes.forEach((box, index) => {
      expect(box.left, `${width}`).toBeGreaterThanOrEqual(0);
      expect(box.right, `${width}`).toBeLessThanOrEqual(width);
      for (const other of boxes.slice(index + 1)) {
        const apart =
          box.right <= other.left || other.right <= box.left ||
          box.bottom <= other.top || other.bottom <= box.top;
        expect(apart, `links overlap at ${width}`).toBe(true);
      }
    });
    const extra = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(extra, `${width}`).toBe(0);
    if (isNarrow) {
      await page.keyboard.press("Escape");
      await expect(login).toBeHidden();
      await expect(summary).toBeFocused();
    }
  }
});
