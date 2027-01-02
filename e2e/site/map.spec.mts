import { type BrowserContext, expect, type Page, test } from "@playwright/test";
import { lit, queryRows, runSql } from "../../scripts/local-supabase.mts";
import { newVisitor, removePeople } from "../accounts/people.mts";
import { button, newOwner, refreshSite, upToDate } from "../cms/pages.mts";
import { keepSettings, restoreSettings } from "./settings.mts";

test.beforeAll(async () => {
  await removePeople();
  keepSettings("company");
});
test.afterAll(async ({ browser }) => {
  restoreSettings();
  const { page } = await newOwner(browser);
  await refreshSite(page);
  await removePeople();
});

const place = "0x1a2b:0x3c4d";
const full = `https://www.google.com/maps/place/TEST+House/@27.7,85.3,17z/data=!3m1!1s${place}`;

/** A pretend Google. It keeps every address that the browser asks for. */
async function pretendGoogle(context: BrowserContext): Promise<string[]> {
  const asked: string[] = [];
  await context.route(/^https?:\/\/(?!localhost)/, (route) => {
    asked.push(route.request().url());
    return route.fulfill({ contentType: "text/html", body: "<h1>TEST map</h1><a href='#x'>TEST link in the map</a>" });
  });
  return asked;
}

async function save(page: Page, label: string, value: string) {
  await page.goto("/admin/settings");
  await page.getByLabel(label, { exact: true }).fill(value);
  await button(page, "Save: Company details").click();
}

const showMap = (page: Page) => page.getByRole("button", { name: "Show map" });
const insideMap = (page: Page) => page.frameLocator('iframe[title="Map of our office"]').getByText("TEST map", { exact: true });
const heightOf = (page: Page) => page.evaluate(() => document.documentElement.scrollHeight);

test("staff change the map link, and everything but a Google Maps address is refused", async ({ browser }) => {
  const { page } = await newOwner(browser);
  const stored = () => queryRows<{ value: { mapLink: string; mapPlace?: string } }>("select value from public.site_settings where key = 'company'")[0]!.value;
  const before = stored().mapLink;
  for (const bad of ["https://example.com/maps", "javascript:alert(1)", `<iframe src="${full}"></iframe>`, "https://www.google.com.example.com/maps?q=x"]) {
    await save(page, "Link to the map", bad);
    await expect(page.getByLabel("Link to the map"), bad).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByText("Use a link from Google Maps that starts with https://")).toBeVisible();
    expect(stored().mapLink).toBe(before);
  }
  await save(page, "Link to the map", full);
  await expect(upToDate(page)).toBeVisible();
  expect(stored()).toMatchObject({ mapLink: full, mapPlace: place });

  // By hand, with a place of one's own: it is not taken.
  const [row] = queryRows<{ updated_at: string }>("select updated_at from public.site_settings where key = 'company'");
  const answer = await page.request.post("/admin/settings/request", {
    headers: { origin: new URL(page.url()).origin },
    data: { group: "company", opened: row!.updated_at, value: { ...stored(), mapPlace: "E2E other place" } },
  });
  expect(answer.status()).toBe(200);
  expect(stored().mapPlace).toBe(place);

  const visitor = await newVisitor(browser);
  const asked = await pretendGoogle(visitor.context());
  await visitor.goto("/insights");
  const footer = visitor.getByRole("contentinfo");
  await expect(footer.getByRole("link", { name: "Open in Google Maps (new tab)" })).toHaveAttribute("href", full);
  await showMap(visitor).click();
  await expect(insideMap(visitor)).toBeVisible();
  expect(new URL(asked[0]!).searchParams.get("pb")).toBe(`!1m3!3m2!1m1!1s${place}`);
});

test("nothing goes to Google before the click, and nothing moves after it", async ({ browser }) => {
  const visitor = await newVisitor(browser);
  const asked = await pretendGoogle(visitor.context());
  await visitor.setViewportSize({ width: 375, height: 812 });
  for (const path of ["/", "/insights", "/documents"]) {
    asked.length = 0;
    await visitor.goto(path);
    await showMap(visitor).scrollIntoViewIfNeeded();
    await showMap(visitor).hover();
    await visitor.waitForLoadState("networkidle");
    await expect(showMap(visitor)).toHaveCount(1);
    await expect(visitor.locator("iframe")).toHaveCount(0);
    expect(asked, path).toEqual([]);
    expect(await visitor.content()).not.toMatch(/rel="(preconnect|dns-prefetch)"[^>]*google/);

    const [height, link] = [await heightOf(visitor), visitor.getByRole("link", { name: "Open in Google Maps (new tab)" })];
    const top = (await link.boundingBox())!.y;
    await showMap(visitor).click();
    await expect(insideMap(visitor)).toBeVisible();
    expect(await heightOf(visitor)).toBe(height);
    expect((await link.boundingBox())!.y).toBe(top);
    expect(await visitor.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
    expect(asked).toHaveLength(1);
    expect(asked[0]).toMatch(/^https:\/\/www\.google\.com\/maps\/embed\?pb=/);
  }
});

test("the map opens by keyboard, and the keyboard goes on in it", async ({ browser }) => {
  const visitor = await newVisitor(browser);
  await pretendGoogle(visitor.context());
  await visitor.goto("/documents");
  await showMap(visitor).focus();
  await visitor.keyboard.press("Enter");
  await expect(insideMap(visitor)).toBeVisible();
  await expect(visitor.locator("iframe")).toBeFocused();
  await visitor.keyboard.press("Tab");
  await expect(visitor.frameLocator("iframe").getByRole("link")).toBeFocused();
  await visitor.keyboard.press("Tab");
  await expect(visitor.getByRole("link", { name: "Open in Google Maps (new tab)" })).toBeFocused();
});

test("other frames stay blocked, also from Google", async ({ browser }) => {
  const visitor = await newVisitor(browser);
  const asked = await pretendGoogle(visitor.context());
  await visitor.goto("/documents");
  for (const address of ["https://www.google.com/maps", "https://www.google.com/maps/embed/v1/place", "https://maps.google.com/maps/embed", "https://example.com/"]) {
    const blocked = await visitor.evaluate(
      (src) =>
        new Promise<string>((done) => {
          document.addEventListener("securitypolicyviolation", (event) => done(event.effectiveDirective), { once: true });
          const frame = document.createElement("iframe");
          frame.src = src;
          document.body.append(frame);
        }),
      address,
    );
    expect(blocked, address).toBe("frame-src");
  }
  expect(asked).toEqual([]);
});

test("the login has the link only, and the map works for somebody who comes from there", async ({ browser }) => {
  const visitor = await newVisitor(browser);
  await pretendGoogle(visitor.context());
  await visitor.goto("/login");
  await expect(visitor.getByRole("link", { name: "Open in Google Maps (new tab)" })).toBeVisible();
  await expect(showMap(visitor)).toHaveCount(0);
  await visitor.getByRole("banner").getByRole("link", { name: "Documents" }).click();
  await expect(visitor).toHaveURL(/\/documents$/);
  await showMap(visitor).click();
  await expect(insideMap(visitor)).toBeVisible();
});

test("a long Nepali address fits on a phone", async ({ browser }) => {
  const address = "डिल्लीबजार हाइट मार्ग, काठमाडौं महानगरपालिका, बागमती प्रदेश, नेपाल ".repeat(3).trim();
  const { page } = await newOwner(browser);
  runSql(`update public.site_settings set value = value || ${lit(JSON.stringify({ mapLink: "", mapPlace: "" }))}::jsonb where key = 'company';`);
  await save(page, "Address", address);
  await expect(upToDate(page)).toBeVisible();
  const visitor = await newVisitor(browser);
  const asked = await pretendGoogle(visitor.context());
  await visitor.setViewportSize({ width: 375, height: 812 });
  await visitor.goto("/documents");
  await expect(visitor.getByRole("contentinfo")).toContainText(address);
  expect(await visitor.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await showMap(visitor).click();
  await expect(insideMap(visitor)).toBeVisible();
  expect(new URL(asked[0]!).searchParams.get("pb")).toBe(`!1m2!2m1!1s${address}`);
});
