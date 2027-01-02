import { type ChildProcess, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createServer } from "node:net";
import { expect, test } from "@playwright/test";

/*
 * The same build, started with the address of a database that does not answer.
 * Every answer must be a clear one, and none may say how the site is made.
 */

let site = "";
const internals = /127\.0\.0\.1|ECONNREFUSED|fetch failed|supabase|postgres|PGRST|node_modules|\bat \w+ \(|_FAKE/i;
let server: ChildProcess;

/** A port that nobody uses: another project may be running on this computer. */
const freePort = () =>
  new Promise<number>((resolve, reject) => {
    const probe = createServer().once("error", reject);
    probe.listen(0, () => {
      const address = probe.address();
      probe.close(() => (address && typeof address === "object" ? resolve(address.port) : reject(new Error("No port"))));
    });
  });

test.beforeAll(async () => {
  const port = await freePort();
  site = `http://localhost:${port}`;
  server = spawn("node_modules/.bin/next", ["start", "-p", String(port)], {
    stdio: "ignore",
    env: {
      ...process.env,
      // Nothing listens on port 9.
      SUPABASE_URL: "http://127.0.0.1:9",
      SUPABASE_PUBLISHABLE_KEY: "sb_publishable_FAKE",
      SUPABASE_SECRET_KEY: "sb_secret_FAKE",
      LOGIN_THROTTLE_SECRET: "FAKE-only-for-tests-on-this-computer",
      RESEND_API_KEY: "",
    },
  });
  await expect(async () => {
    // Ours, and not another program.
    expect(server.exitCode).toBeNull();
    expect(await (await fetch(`${site}/robots.txt`)).text()).toContain("/sitemap.xml");
  }).toPass({ timeout: 30_000 });
});
test.afterAll(() => {
  server.kill();
});

for (const path of ["/insights", "/insights/no-such", "/documents", "/login", "/portal", "/admin", "/investors"]) {
  test(`${path} is clear and shows nothing internal without a database`, async ({ page }) => {
    const response = await page.goto(site + path);
    await expect(page).toHaveTitle(/Emergent Investment/);
    await expect(page.locator("h1").first()).toBeVisible();
    expect(await page.locator("body").innerText()).not.toMatch(internals);
    expect(await response?.text()).not.toMatch(/127\.0\.0\.1:9|ECONNREFUSED|_FAKE/);
  });
}

test("lists for programs and files fail plainly, and are not kept", async ({ request }) => {
  for (const path of ["/feed.xml", "/sitemap.xml", "/latest.json?kind=article&count=3", `/files/${randomUUID()}`]) {
    const answer = await request.get(site + path, { maxRedirects: 0 });
    expect(answer.status(), path).toBeGreaterThanOrEqual(400);
    expect(await answer.text(), path).not.toMatch(/127\.0\.0\.1:9|ECONNREFUSED|_FAKE|node_modules/);
    expect(answer.headers()["cache-control"] ?? "", path).not.toMatch(/s-maxage|public/);
  }
});

test("a login says that it did not work and keeps the name", async ({ page }) => {
  await page.goto(`${site}/login`);
  await page.getByLabel("Email or mobile number").fill("e2e@example.com");
  await page.getByLabel("Password", { exact: true }).fill("FAKE password 1234");
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toBeVisible();
  expect(await page.getByRole("main").innerText()).not.toMatch(internals);
  await expect(page.getByLabel("Email or mobile number")).toHaveValue("e2e@example.com");
  await expect(page).toHaveURL(`${site}/login`);
});

test("a message is not lost quietly", async ({ request }) => {
  const answer = await request.post(`${site}/contact/request`, {
    headers: { origin: site },
    data: { name: "E2E", email: "a@example.com", subject: "E2E", message: "E2E" },
  });
  expect(answer.status()).toBe(503);
  expect(await answer.json()).toEqual({ result: "failed" });
});
