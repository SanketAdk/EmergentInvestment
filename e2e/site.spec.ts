import { expect, type Page, test } from "@playwright/test";

const button = (page: Page) => page.getByRole("navigation", { name: "Main" }).locator("summary");

/** By its address: the owner can change its label. */
const loginLink = (page: Page) =>
  page.getByRole("navigation", { name: "Main" }).locator('a[href="/login"]:visible');

/** On a phone the links are behind a button. The menu may have any number of them. */
async function openMenu(page: Page): Promise<void> {
  if (await button(page).isVisible()) await button(page).click();
}

test("home page shows the company, contact details and no owner links", async ({
  page,
}) => {
  const problems: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") problems.push(message.text());
  });
  page.on("pageerror", (error) => problems.push(error.message));

  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  await expect(
    page.getByRole("main").getByRole("link", { name: /@/ }),
  ).toHaveAttribute("href", /^mailto:/);
  await expect(
    page.locator('a[href^="/admin"], a[href^="/investors"]'),
  ).toHaveCount(0);
  // Includes anything the Content Security Policy blocked.
  expect(problems).toEqual([]);
});

test("no script of ours tries to evaluate text as code", async ({ page }) => {
  await page.addInitScript(() => {
    const seen = window as unknown as { blocked: string[] };
    seen.blocked = [];
    document.addEventListener("securitypolicyviolation", ({ blockedURI, violatedDirective }) =>
      seen.blocked.push(`${violatedDirective} ${blockedURI}`),
    );
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(page.getByLabel("Name")).toBeFocused();
  expect(await page.evaluate(() => (window as unknown as { blocked: string[] }).blocked)).toEqual([]);
});

test("Investor Login leads to the login page", async ({ page }) => {
  await page.goto("/");
  await openMenu(page);
  await loginLink(page).click();
  await expect(page).toHaveURL("/login");
  await expect(
    page.getByRole("heading", { level: 1, name: "Investor Login" }),
  ).toBeVisible();
});

test("the keyboard reaches the content and the login link", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to content" });
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();

  await page.goto("/");
  // Past the skip link and the logo. On a phone, Enter then opens the menu.
  for (let i = 0; i < 3; i++) await page.keyboard.press("Tab");
  if (await button(page).isVisible()) {
    await expect(button(page)).toBeFocused();
    await page.keyboard.press("Enter");
  }
  const login = loginLink(page);
  await expect(login).toBeVisible();
  const isFocused = () => login.evaluate((element) => element === document.activeElement);
  for (let i = 0; i < 60 && !(await isFocused()); i++) await page.keyboard.press("Tab");
  await expect(login).toBeFocused();
  await expect(login).toHaveCSS("outline-style", "solid");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL("/login");
});

for (const path of ["/", "/login", "/no-such-page"]) {
  test(`${path} does not scroll sideways`, async ({ page }) => {
    await page.goto(path);
    const extra = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    );
    expect(extra).toBe(0);
  });
}

test("security headers are sent on pages and on errors", async ({ request }) => {
  for (const path of ["/", "/login", "/no-such-page"]) {
    const headers = (await request.get(path)).headers();
    const policy = headers["content-security-policy"];
    expect(policy).toContain("frame-ancestors 'none'");
    expect(policy).not.toContain("unsafe-eval");
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["permissions-policy"]).toContain("camera=()");
    expect(headers["x-powered-by"]).toBeUndefined();
  }
});

test("the component page does not exist in production", async ({ request }) => {
  expect((await request.get("/dev/components")).status()).toBe(404);
});

for (const path of [
  "/no-such-page", "/admin/no-such", "/admin/pages/no/such", "/investors/a/b",
  "/portal/no-such", "/login/no-such", "/files", "/files/no/such",
]) {
  test(`${path} says in words that there is no such page`, async ({ page }) => {
    const answer = await page.goto(path);
    expect(answer?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1, name: "Page not found" })).toBeVisible();
  });
}
