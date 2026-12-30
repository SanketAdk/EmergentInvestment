import { type Browser, type BrowserContextOptions, expect, type Page, test } from "@playwright/test";

import { queryRows } from "../../scripts/local-supabase.mts";

/* The moving hero of the home page. It changes nothing in the database. */

const hero = (page: Page) => page.locator('[aria-roledescription="carousel"]');
const shown = (page: Page) => page.locator('[data-slide="shown"]');
const slide = (page: Page, number: number) => page.getByRole("button", { name: `Slide ${number}`, exact: true });
const moving = (page: Page) => expect(hero(page)).toHaveAttribute("data-scene", "moving", { timeout: 20_000 });

/** A visitor of their own, and every script that the page fetched, with its size. */
async function visit(browser: Browser, options: BrowserContextOptions = {}, before?: string) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  if (before) await page.addInitScript(before);
  const scripts: string[] = [];
  const problems: string[] = [];
  page.on("response", (response) => {
    if (response.request().resourceType() === "script") scripts.push(response.url());
  });
  page.on("console", (message) => message.type() === "error" && problems.push(message.text()));
  page.on("pageerror", (error) => problems.push(error.message));
  await page.goto("/");
  return { page, scripts, problems, close: () => context.close() };
}

async function slidesWork(page: Page) {
  await slide(page, 1).click();
  await expect(shown(page)).toHaveAttribute("aria-label", "1 of 3");
  await page.getByRole("button", { name: "Next slide" }).click();
  await expect(shown(page)).toHaveAttribute("aria-label", "2 of 3");
  await page.getByRole("button", { name: "Previous slide" }).click();
  await page.getByRole("button", { name: "Previous slide" }).click();
  await expect(shown(page)).toHaveAttribute("aria-label", "3 of 3");
  await expect(slide(page, 3)).toHaveAttribute("aria-current", "true");
  await expect(shown(page).getByRole("heading")).toBeVisible();
}

test("the menu has its links in order, and each one opens something", async ({ page }) => {
  await page.goto("/");
  const links = page.getByRole("navigation", { name: "Main" }).getByRole("link");
  const found = await links.evaluateAll((all) => all.map((link) => [link.textContent, link.getAttribute("href")]));
  // The menu belongs to the staff. src/sections/sections.test.tsx has the one of the launch.
  const [menu] = queryRows<{ value: { items: { label?: string; href?: string }[]; login: string } }>(
    "select value from public.site_settings where key = 'menu'",
  );
  const wanted = (menu?.value.items ?? []).filter(({ href }) => href).map(({ label, href }) => [label, href]);
  expect(found).toEqual([...wanted, [menu?.value.login, "/login"]]);
  for (const [, href] of wanted) {
    if (href?.startsWith("/")) expect((await page.request.get(href)).status(), href).toBe(200);
  }
  // From another page too.
  for (const [name, place] of [["About", "#about"], ["Contact Us", "#contact"]] as const) {
    await page.goto("/insights");
    await links.filter({ hasText: name }).click();
    await expect(page).toHaveURL(`/${place}`);
    await expect(page.locator(place)).toBeInViewport();
  }
});

test("slides change by button, key and swipe, and never lose the text", async ({ browser }) => {
  const { page, problems, close } = await visit(browser, { hasTouch: true });
  await moving(page);
  await slidesWork(page);
  await slide(page, 3).focus();
  await page.keyboard.press("ArrowRight");
  await expect(shown(page)).toHaveAttribute("aria-label", "1 of 3");
  await page.keyboard.press("ArrowLeft");
  await expect(shown(page)).toHaveAttribute("aria-label", "3 of 3");

  const swipe = (from: [number, number], to: [number, number]) =>
    hero(page).evaluate((element, [start, end]) => {
      const at = ([clientX, clientY]: number[]) =>
        new Touch({ identifier: 1, target: element, clientX: clientX ?? 0, clientY: clientY ?? 0 });
      element.dispatchEvent(new TouchEvent("touchstart", { bubbles: true, touches: [at(start)] }));
      element.dispatchEvent(new TouchEvent("touchend", { bubbles: true, changedTouches: [at(end)] }));
    }, [from, to] as const);
  await swipe([300, 300], [100, 310]);
  await expect(shown(page)).toHaveAttribute("aria-label", "1 of 3");
  // Scrolling is no swipe.
  await swipe([300, 500], [220, 200]);
  await expect(shown(page)).toHaveAttribute("aria-label", "1 of 3");
  // Slides that are not shown cannot be reached with the keyboard.
  await expect(page.locator('[data-slide="waiting"] a').first()).toBeHidden();
  expect(problems).toEqual([]);
  await close();
});

test("it changes by itself, and stops on hover, on focus, after use and with the pause button", async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.clock.install();
  await page.goto("/");
  const first = expect(shown(page));
  await first.toHaveAttribute("aria-label", "1 of 3");
  await page.clock.runFor(10_500);
  await expect(shown(page)).toHaveAttribute("aria-label", "2 of 3");
  const stays = async () => {
    const before = await shown(page).getAttribute("aria-label");
    await page.clock.runFor(25_000);
    await expect(shown(page)).toHaveAttribute("aria-label", before ?? "");
  };
  await hero(page).hover();
  await stays();
  await page.mouse.move(0, 0);
  await shown(page).getByRole("link").focus();
  await stays();
  await shown(page).getByRole("link").blur();

  await page.getByRole("button", { name: "Pause the movement" }).click();
  await page.mouse.move(0, 0);
  await page.getByRole("button", { name: "Start the movement" }).blur();
  await stays();
  await page.getByRole("button", { name: "Start the movement" }).click();
  await page.getByRole("button", { name: "Pause the movement" }).blur();
  await page.mouse.move(0, 0);
  const last = await shown(page).getAttribute("aria-label");
  await page.clock.runFor(10_500);
  await expect(shown(page)).not.toHaveAttribute("aria-label", last ?? "");
  await slide(page, 1).click();
  await slide(page, 1).blur();
  await page.mouse.move(0, 0);
  await stays();
  await context.close();
});

test("with reduced motion or data saving, the still image and the slides work without the scene", async ({ browser }) => {
  const saving = 'Object.defineProperty(navigator, "connection", { value: { saveData: true } });';
  const normal = await visit(browser);
  await moving(normal.page);
  for (const [options, before] of [[{ reducedMotion: "reduce" }, undefined], [{}, saving]] as const) {
    const { page, scripts, problems, close } = await visit(browser, options, before);
    await slidesWork(page);
    await page.waitForTimeout(3000);
    await expect(hero(page)).toHaveAttribute("data-scene", "still");
    await expect(page.getByRole("button", { name: /the movement$/ })).toHaveCount(0);
    // The code of the scene was never fetched.
    expect(scripts.length).toBeLessThan(normal.scripts.length);
    expect(problems).toEqual([]);
    await close();
  }
  await normal.close();
});

test("without WebGL, or when it stops, the still image and the slides stay", async ({ browser }) => {
  const without = `const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
      return String(kind).startsWith("webgl") ? null : get.call(this, kind, ...rest);
    };`;
  const none = await visit(browser, {}, without);
  await none.page.waitForTimeout(3000);
  await expect(hero(none.page)).toHaveAttribute("data-scene", "still");
  await slidesWork(none.page);
  await none.close();

  const lost = await visit(browser);
  await moving(lost.page);
  await lost.page.locator("canvas").evaluate((canvas) => {
    canvas.dispatchEvent(new Event("webglcontextlost", { cancelable: true }));
  });
  await expect(hero(lost.page)).toHaveAttribute("data-scene", "still");
  await slidesWork(lost.page);
  const image = lost.page.locator("[data-scene] img:not(.opacity-0)");
  await expect.poll(() => image.evaluate((found: HTMLImageElement) => found.naturalWidth)).toBe(1600);
  await lost.close();
});

test("the text is there without JavaScript, and nothing moves on the page while it loads", async ({ browser }) => {
  const plain = await visit(browser, { javaScriptEnabled: false });
  await expect(plain.page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(shown(plain.page).getByRole("link")).toBeVisible();
  await plain.close();

  const watch = `window.moved = 0;
    new PerformanceObserver((list) => { for (const entry of list.getEntries()) window.moved += entry.value; })
      .observe({ type: "layout-shift", buffered: true });`;
  const { page, close } = await visit(browser, {}, watch);
  await moving(page);
  await expect(page.getByText(/^Loading the newest/)).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { moved: number }).moved)).toBeLessThan(0.1);
  await close();
});

test("only a page with the hero fetches the scene, and leaving ends it", async ({ browser }) => {
  const { page, scripts, problems, close } = await visit(browser);
  await moving(page);
  await page.evaluate(() => {
    const canvas = document.querySelector("canvas");
    const kept = window as unknown as { ended: boolean };
    kept.ended = false;
    canvas?.addEventListener("webglcontextlost", () => (kept.ended = true));
  });
  const before = scripts.length;
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Insights" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Insights" })).toBeVisible();
  await expect(page.locator("canvas")).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => (window as unknown as { ended: boolean }).ended)).toBe(true);
  expect(problems).toEqual([]);
  await close();

  const other = await browser.newContext();
  const insights = await other.newPage();
  const fetched: string[] = [];
  insights.on("response", (response) => response.request().resourceType() === "script" && fetched.push(response.url()));
  await insights.goto("/insights");
  await insights.waitForTimeout(3000);
  const scene = scripts.slice(0, before).filter((url) => !fetched.includes(url));
  expect(scene.length).toBeGreaterThan(0);
  await expect(insights.locator("canvas")).toHaveCount(0);
  await other.close();
});
