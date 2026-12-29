import { randomUUID } from "node:crypto";
import { type Browser, expect, type Page, test } from "@playwright/test";
import { lit, queryRows, runSql } from "../../scripts/local-supabase.mts";
import { totpCode } from "../../tests/access/totp.mts";
import {
  createPerson,
  enterCode,
  heading,
  investorPage,
  loggedActions,
  logIn,
  newVisitor,
  ownerPage,
  type Person,
  removePeople,
} from "../accounts/people.mts";

const address = (name: string) => `e2e-${name}-${randomUUID().slice(0, 8)}`;
const removePages = () => void runSql("delete from public.pages where slug like 'e2e-%';");

test.beforeAll(() => {
  removePages();
  removePeople();
});
test.afterAll(() => {
  removePages();
  removePeople();
});

async function newOwner(browser: Browser): Promise<{ person: Person; page: Page }> {
  const person = await createPerson("owner");
  return { person, page: await ownerPage(browser, person) };
}

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

/** Adds a page through the site and returns its id. */
async function addPage(page: Page, title: string, slug: string): Promise<string> {
  await page.goto("/admin/pages/new");
  await page.getByLabel("Title").fill(title);
  await page.getByLabel("Address").fill(slug);
  await button(page, "Add page").click();
  await expect(heading(page, `Edit: ${title}`)).toBeVisible();
  await expect(button(page, "Save draft")).toBeEnabled();
  return new URL(page.url()).pathname.split("/").at(-1) ?? "";
}

async function addLargeHeading(page: Page, text: string): Promise<void> {
  await button(page, "Add “Large heading”").click();
  await page.getByLabel("Heading", { exact: true }).last().fill(text);
}

/**
 * Drags with the mouse, step by step. The sections are closed first, so that both
 * are on the screen. With dragTo(), Playwright scrolls between pressing and
 * releasing. The mouse may then stay on the same spot, and no drag starts.
 */
async function dragSection(page: Page, from: number, to: number): Promise<void> {
  for (const number of [from, to]) await button(page, `Close section ${number}`).click();
  const source = page.getByTestId("drag-handle").nth(from - 1);
  const target = page.getByTestId("drag-handle").nth(to - 1);
  await source.hover();
  await expect(target).toBeInViewport({ ratio: 1 });
  const middle = async (handle: typeof source) => {
    const box = await handle.boundingBox();
    if (!box) throw new Error("The drag handle is not on the screen.");
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };
  const start = await middle(source);
  const end = await middle(target);
  expect(Math.abs(end.y - start.y)).toBeGreaterThan(20);

  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 15 });
  await page.mouse.up();
}

const saved = (page: Page) => page.getByText("Draft saved. Visitors do not see it until you publish.");
const upToDate = (page: Page) => page.getByText("The site is up to date.");
const sectionTitles = (page: Page) => page.getByRole("heading", { level: 3, name: /^\d+\. / });
const versions = (id: string) =>
  queryRows<{ content: string; published: boolean }>(`
    select content::text as content, published_at is not null as published
    from public.revisions where page_id = ${lit(id)} order by number
  `);

test("a page is written, arranged, published, seen by a visitor, and taken off again", async ({ browser }) => {
  const { page } = await newOwner(browser);
  const visitor = await newVisitor(browser);
  const slug = address("whole");
  const id = await addPage(page, "E2E whole", slug);

  // An unfinished draft is saved, but cannot be published.
  await button(page, "Add “Large heading”").click();
  await button(page, "Save draft").click();
  await expect(saved(page)).toBeVisible();
  await button(page, "Publish").click();
  await expect(page.getByText("This page cannot be published yet.")).toBeVisible();
  await expect(page.getByText("Add a heading.")).toBeVisible();
  await expect(page.getByLabel("Heading", { exact: true })).toBeFocused();
  await page.getByLabel("Heading", { exact: true }).fill("E2E first");

  // Formatted text, with a link that is refused and one that is not.
  await button(page, "Add “Text”").click();
  const text = page.getByRole("textbox", { name: "Text", exact: true });
  await text.click();
  await page.keyboard.type("E2E words");
  await page.keyboard.press("Control+A");
  await button(page, "Bold").click();
  await button(page, "Link").click();
  await page.getByLabel("Link address").fill("javascript:alert(1)");
  await button(page, "Add link").click();
  await expect(page.getByText(/Use a full address such as/)).toBeVisible();
  await page.getByLabel("Link address").fill("/e2e-target");
  await button(page, "Add link").click();

  // Moved by button, which keeps the focus, then back by dragging.
  await expect(sectionTitles(page)).toHaveText([/Large heading/, /Text/]);
  await button(page, "Up: move section 2").click();
  await expect(sectionTitles(page)).toHaveText([/Text/, /Large heading/]);
  await expect(button(page, "Down: move section 1")).toBeFocused();
  await expect(text).toContainText("E2E words");
  await dragSection(page, 2, 1);
  await expect(sectionTitles(page)).toHaveText([/Large heading/, /Text/]);
  await button(page, "Edit section 1").click();

  // A copy, which is then hidden.
  await button(page, "Duplicate section 1").click();
  await expect(sectionTitles(page)).toHaveCount(3);
  await page.getByLabel("Heading", { exact: true }).nth(1).fill("E2E hidden copy");
  await page.getByLabel("Hide this section from visitors").nth(1).check();

  // Nothing is public yet. The address is now stored as "not found".
  expect((await visitor.goto(`/${slug}`))?.status()).toBe(404);
  await button(page, "Publish").click();
  await expect(upToDate(page)).toBeVisible();
  await expect(page.getByText("Everything is saved.")).toBeVisible();

  await visitor.goto(`/${slug}`);
  await expect(visitor.getByRole("heading", { level: 1 })).toHaveText("E2E first");
  await expect(visitor.getByRole("link", { name: "E2E words" })).toHaveAttribute("href", "/e2e-target");
  await expect(visitor.locator("main strong")).toHaveText("E2E words");
  await expect(visitor.getByText("E2E hidden copy")).toHaveCount(0);

  // A later draft stays private until it is published.
  await page.getByLabel("Heading", { exact: true }).first().fill("E2E second");
  await button(page, "Save draft").click();
  await expect(saved(page)).toBeVisible();
  await expect(page.getByText("Live, with changes not published yet")).toBeVisible();
  await visitor.reload();
  await expect(visitor.getByRole("heading", { level: 1 })).toHaveText("E2E first");

  page.once("dialog", (dialog) => dialog.accept());
  await button(page, "Take off the site").click();
  await expect(upToDate(page)).toBeVisible();
  expect((await visitor.reload())?.status()).toBe(404);
  expect(loggedActions(id)).toEqual(["page.added", "page.published", "page.unpublished"]);
});

test("the address is suggested from the title until the owner changes it", async ({ browser }) => {
  const { page } = await newOwner(browser);
  await page.goto("/admin/pages/new");
  await expect(button(page, "Add page")).toBeEnabled();
  const title = page.getByLabel("Title");
  const field = page.getByLabel("Address");
  await title.fill("E2E Our Team");
  await expect(field).toHaveValue("e2e-our-team");
  await title.fill("E2E Our Team & Friends");
  await expect(field).toHaveValue("e2e-our-team-friends");
  await field.fill("e2e-mine");
  await title.fill("E2E Something else");
  await expect(field).toHaveValue("e2e-mine");
});

test("a save after the session has ended keeps the text, and works after logging in again", async ({ browser }) => {
  const { person, page } = await newOwner(browser);
  const id = await addPage(page, "E2E session", address("session"));
  await addLargeHeading(page, "E2E long text that must not be lost");

  runSql(`delete from auth.sessions where user_id = ${lit(person.id)};`);
  for (const name of ["Save draft", "Publish"]) {
    await button(page, name).click();
    await expect(
      page.getByText("You have been logged out. Nothing you typed here is lost."),
    ).toBeVisible();
    await expect(page.getByText(`press “${name}” again`)).toBeVisible();
    await expect(page.getByLabel("Heading", { exact: true })).toHaveValue(
      "E2E long text that must not be lost",
    );
  }
  expect(versions(id)).toHaveLength(1);

  const opened = page.context().waitForEvent("page");
  await page.getByRole("link", { name: "Log in again in a new tab" }).click();
  const tab = await opened;
  await logIn(tab, "/admin", person.email, person.password);
  await enterCode(tab, totpCode(person.keys[0] ?? ""));
  await expect(heading(tab, "Website")).toBeVisible();

  await button(page, "Save draft").click();
  await expect(saved(page)).toBeVisible();
  expect(versions(id).at(-1)?.content).toContain("E2E long text that must not be lost");
});

test("a second tab is warned, and can keep its text without losing the other", async ({ browser }) => {
  const { page: first } = await newOwner(browser);
  const id = await addPage(first, "E2E tabs", address("tabs"));
  await addLargeHeading(first, "E2E start");
  await button(first, "Save draft").click();
  await expect(saved(first)).toBeVisible();

  const second = await first.context().newPage();
  const open = async () => {
    await second.goto(`/admin/pages/${id}`);
    await button(second, "Edit section 1").click();
  };
  await open();
  await first.getByLabel("Heading", { exact: true }).fill("E2E from the first tab");
  await button(first, "Save draft").click();
  await expect(saved(first)).toBeVisible();

  await second.getByLabel("Heading", { exact: true }).fill("E2E from the second tab");
  for (const name of ["Save draft", "Publish"]) {
    await button(second, name).click();
    await expect(second.getByText(/^This page was saved somewhere else on /)).toBeVisible();
  }
  expect(versions(id).at(-1)?.content).toContain("E2E from the first tab");

  await button(second, "Keep mine").click();
  await expect(saved(second)).toBeVisible();
  const contents = versions(id).map(({ content }) => content);
  expect(contents.at(-2)).toContain("E2E from the first tab");
  expect(contents.at(-1)).toContain("E2E from the second tab");

  // The first tab is now the late one, and opens the other version instead.
  await first.getByLabel("Heading", { exact: true }).fill("E2E given up");
  await button(first, "Save draft").click();
  await button(first, "Open the other version").click();
  await expect(first.getByText("E2E from the second tab")).toBeVisible();
  expect(versions(id)).toHaveLength(contents.length);
});

test("when the site does not show a change, the owner can refresh it", async ({ browser }) => {
  const { page } = await newOwner(browser);
  const slug = address("refresh");
  await addPage(page, "E2E refresh", slug);
  await addLargeHeading(page, "E2E refresh");

  await page.route(`**/${slug}`, (route) => route.fulfill({ status: 500, body: "" }));
  await button(page, "Publish").click();
  await expect(page.getByText("Published. But the site may not show it yet.")).toBeVisible({
    timeout: 20_000,
  });
  await page.unroute(`**/${slug}`);
  await button(page, "Refresh the site").click();
  await expect(upToDate(page)).toBeVisible();
});

test("a page is hidden, shown, moved after a warning, and deleted", async ({ browser }) => {
  const { page } = await newOwner(browser);
  const visitor = await newVisitor(browser);
  const slug = address("move");
  const moved = address("moved");
  const id = await addPage(page, "E2E move", slug);
  await addLargeHeading(page, "E2E move");
  await button(page, "Publish").click();
  await expect(upToDate(page)).toBeVisible();

  await page.goto("/admin/pages");
  await button(page, "Hide E2E move").click();
  await expect(upToDate(page)).toBeVisible();
  expect((await visitor.goto(`/${slug}`))?.status()).toBe(404);
  await button(page, "Show E2E move").click();
  await expect(page.getByText("Visitors can see “E2E move” again.")).toBeVisible();
  await expect(upToDate(page)).toBeVisible();
  expect((await visitor.reload())?.status()).toBe(200);

  await page.getByRole("link", { name: "Change address or delete E2E move" }).click();
  await expect(page.getByText("Old links to this page will stop working")).toBeVisible();
  const field = page.getByLabel("Address", { exact: true });
  await field.fill("admin");
  await button(page, "Change address").click();
  await expect(page.getByText("The site itself uses this address. Choose another.")).toBeVisible();
  await field.fill(moved);
  await button(page, "Change address").click();
  await expect(page.getByText(/^Error: Tick this box/)).toBeVisible();
  expect((await visitor.reload())?.status()).toBe(200);
  await page.getByLabel(/^I understand that old links/).check();
  await button(page, "Change address").click();
  await expect(upToDate(page)).toBeVisible();
  expect((await visitor.reload())?.status()).toBe(404);
  expect((await visitor.goto(`/${moved}`))?.status()).toBe(200);

  const confirm = page.getByLabel("Type the title of the page to delete it");
  await confirm.fill("something else");
  await button(page, "Delete for good").click();
  await expect(page.getByText("This is not the title of the page as shown above.")).toBeVisible();
  await confirm.fill("E2E move");
  await button(page, "Delete for good").click();
  await expect(page.getByText("“E2E move” is deleted.")).toBeVisible();
  await expect(upToDate(page)).toBeVisible();
  expect((await visitor.reload())?.status()).toBe(404);
  expect(loggedActions(id)).toEqual([
    "page.added",
    "page.published",
    "page.hidden",
    "page.shown",
    "page.address-changed",
    "page.deleted",
  ]);
});

test("a damaged section is explained, and the rest can still be edited", async ({ browser }) => {
  const { page } = await newOwner(browser);
  const id = await addPage(page, "E2E damaged", address("broken"));
  await addLargeHeading(page, "E2E good");
  await button(page, "Save draft").click();
  await expect(saved(page)).toBeVisible();
  runSql(`
    update public.revisions set content = jsonb_set(
      content, '{sections}', '[{"type": "no-such-type"}]'::jsonb || (content -> 'sections')
    ) where page_id = ${lit(id)} and number = 2;
  `);

  await page.reload();
  await expect(page.getByText("Visitors do not see this section")).toBeVisible();
  await button(page, "Save draft").click();
  await expect(page.getByText("Remove this section first. Then you can save the page.")).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept());
  await button(page, "Remove section 1").click();
  await button(page, "Save draft").click();
  await expect(saved(page)).toBeVisible();
  expect(versions(id).at(-1)?.content).toContain("E2E good");
  expect(versions(id).at(-1)?.content).not.toContain("no-such-type");
});

test("leaving with unsaved changes asks first", async ({ browser }) => {
  const { page } = await newOwner(browser);
  await addPage(page, "E2E leaving", address("leaving"));
  await addLargeHeading(page, "E2E unsaved");
  await expect(page.getByText("You have changes that are not saved.")).toBeVisible();

  const questions: string[] = [];
  page.on("dialog", (dialog) => {
    questions.push(dialog.type());
    void dialog.dismiss();
  });
  await page.getByRole("link", { name: "All pages" }).click();
  await button(page, "Log out").click();
  await page.evaluate(() => window.location.reload());
  await expect.poll(() => questions).toEqual(["confirm", "confirm", "beforeunload"]);
  await expect(page.getByLabel("Heading", { exact: true })).toHaveValue("E2E unsaved");
});

test("pasted scripts, links and event attributes are never stored", async ({ browser }) => {
  const { page } = await newOwner(browser);
  const id = await addPage(page, "E2E paste", address("paste"));
  await button(page, "Add “Text”").click();
  const text = page.getByRole("textbox", { name: "Text", exact: true });
  await text.click();
  await text.evaluate((element) => {
    const data = new DataTransfer();
    data.setData(
      "text/html",
      `<p onclick="window.hit=1">E2E pasted <a href="javascript:window.hit=1">bad</a>
       <a href="https://example.com" onmouseover="window.hit=1">good</a></p>
       <img src="x" onerror="window.hit=1"><script>window.hit=1</script><iframe src="/"></iframe>`,
    );
    element.dispatchEvent(
      new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }),
    );
  });
  await expect(text).toContainText("E2E pasted");
  await button(page, "Save draft").click();
  await expect(saved(page)).toBeVisible();
  const content = versions(id).at(-1)?.content ?? "";
  expect(content).toContain("https://example.com");
  expect(content).not.toMatch(/javascript:|<script|onclick|onmouseover|onerror|iframe|window\.hit/);
  expect(await page.evaluate(() => "hit" in window)).toBe(false);
});

test("a draft is previewed by the owner only, and an old version is restored", async ({ browser }) => {
  const { page } = await newOwner(browser);
  const id = await addPage(page, "E2E history", address("history"));
  await addLargeHeading(page, "E2E version one");
  await button(page, "Publish").click();
  await expect(upToDate(page)).toBeVisible();

  // Preview saves first, then shows the draft at both widths.
  await page.getByLabel("Heading", { exact: true }).fill("E2E version two");
  await button(page, "Preview").click();
  await expect(heading(page, "Preview: E2E history")).toBeVisible();
  expect(versions(id)).toHaveLength(3);
  const frame = page.frameLocator("iframe");
  await expect(frame.getByRole("heading", { level: 1 })).toHaveText("E2E version two");
  await expect(frame.getByRole("link", { name: "Investor Login" })).toBeVisible();
  const width = () => page.locator("iframe").evaluate((element) => element.clientWidth);
  expect(await width()).toBeGreaterThan(1200);
  await button(page, "Phone").click();
  await expect.poll(width).toBeLessThan(400);

  // Private: never stored, never indexed, and only our own site may frame it.
  const answer = await page.request.get(`/admin/pages/${id}/frame`);
  expect(answer.headers()["cache-control"]).toContain("no-store");
  expect(answer.headers()["x-frame-options"]).toBe("SAMEORIGIN");
  expect(answer.headers()["content-security-policy"]).toContain("frame-ancestors 'self'");
  expect(await answer.text()).toMatch(/<meta name="robots" content="noindex/);
  const visitor = await newVisitor(browser);
  for (const part of ["frame", "preview", "history"]) {
    const seen = await visitor.goto(`/admin/pages/${id}/${part}`);
    expect(await seen?.text(), part).not.toContain("E2E version");
  }

  await page.getByRole("link", { name: "History" }).click();
  await expect(page.getByRole("button", { name: /^Restore the version of/ })).toHaveCount(2);
  // The second in the list is the published one.
  await page.getByRole("link", { name: /^View the version of/ }).nth(1).click();
  await expect(frame.getByRole("heading", { level: 1 })).toHaveText("E2E version one");
  await page.getByRole("link", { name: "History" }).click();
  await page.getByRole("button", { name: /^Restore the version of/ }).first().click();
  await page.getByRole("link", { name: "Open it in the editor" }).click();
  await expect(sectionTitles(page)).toHaveText(["1. Large heading: E2E version one"]);
  const saves = versions(id);
  expect(saves).toHaveLength(4);
  expect(saves[2]?.content).toContain("E2E version two");
  expect(saves[3]?.published).toBe(false);
});

test("only the owner, after the code, can change a page", async ({ browser }) => {
  const { person, page: owner } = await newOwner(browser);
  const id = await addPage(owner, "E2E refused", address("refused"));
  const opened = queryRows<{ id: string }>(
    `select id from public.revisions where page_id = ${lit(id)}`,
  )[0]?.id;
  const draft = { title: "E2E changed", searchTitle: "", searchDescription: "", sections: [] };
  const requests = [
    { do: "add", title: "E2E added", address: address("added") },
    { do: "save", id, opened, page: draft },
    { do: "publish", id, opened, page: draft },
    { do: "unpublish", id },
    { do: "hide", id, hidden: true },
    { do: "move", id, address: address("other"), confirmed: true },
    { do: "delete", id, title: "E2E refused" },
    { do: "restore", id, opened, from: opened },
    { do: "refresh" },
  ];
  const ask = (page: Page, body: unknown) =>
    page.evaluate(async (text) => {
      const response = await fetch("/admin/pages/request", { method: "POST", body: text });
      return { status: response.status, text: await response.text() };
    }, JSON.stringify(body));
  const everything = () => [
    queryRows("select * from public.pages order by id"),
    queryRows("select id from public.revisions order by id"),
    queryRows("select id from public.activity_log order by id"),
  ];

  const visitor = await newVisitor(browser);
  await visitor.goto("/login");
  const investor = await investorPage(browser, await createPerson("investor"));
  const halfway = await newVisitor(browser);
  await logIn(halfway, "/admin", person.email, person.password);
  await expect(heading(halfway, "Enter your code")).toBeVisible();

  const before = everything();
  for (const [who, page] of Object.entries({ visitor, investor, halfway })) {
    for (const request of requests) {
      const answer = await ask(page, request);
      expect(answer, `${request.do} by ${who}`).toEqual({
        status: 401,
        text: JSON.stringify({ result: "signed-out" }),
      });
    }
  }
  expect(everything()).toEqual(before);
  // The same request does work for the owner. Otherwise the refusals prove nothing.
  expect((await ask(owner, requests[1])).status).toBe(200);
});
