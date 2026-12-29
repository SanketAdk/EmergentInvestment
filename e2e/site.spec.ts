import { expect, test } from "@playwright/test";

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

test("Investor Login leads to the login page", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Investor Login" }).click();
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
  for (let i = 0; i < 4; i++) await page.keyboard.press("Tab");
  const login = page.getByRole("link", { name: "Investor Login" });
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
