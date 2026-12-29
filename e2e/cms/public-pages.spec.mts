import { type ChildProcess, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createServer, request as forward, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { expect, test } from "@playwright/test";
import { lit, localSupabase, runSql } from "../../scripts/local-supabase.mts";

// Each address is new: a page is stored after its first visit, also between runs.
const address = (name: string) => `e2e-${name}-${randomUUID().slice(0, 8)}`;

const text = (heading: string, change: object = {}) => ({
  id: randomUUID(),
  type: "text",
  version: 1,
  hidden: false,
  theme: "light",
  arrangement: "above",
  content: { heading, body: { type: "doc", content: [] } },
  ...change,
});

function addPage(slug: string, sections: unknown[], hidden = false): void {
  runSql(`
    insert into public.pages (slug, title, sections, hidden, status, published_at)
    values (${lit(slug)}, 'E2E page', ${lit(JSON.stringify(sections))}, ${hidden}, 'published', now());
  `);
}

const removePages = () => void runSql("delete from public.pages where slug like 'e2e-%';");
test.beforeAll(removePages);
test.afterAll(removePages);

test("the home page is stored after its first visit", async ({ request }) => {
  expect((await request.get("/")).status()).toBe(200);
  const again = await request.get("/");
  expect(again.headers()["x-nextjs-cache"]).toBe("HIT");
  expect(await again.text()).toContain("Investment research from Kathmandu.");
  // It has one address only.
  expect((await request.get("/home")).status()).toBe(404);
});

test("a damaged section is left out and the rest of the page is shown", async ({ page }) => {
  const slug = address("damaged");
  addPage(slug, [
    text("E2E first"),
    text("E2E damaged", { content: { heading: 5 } }),
    { type: "no-such-type" },
    text("E2E hidden", { hidden: true }),
    text("E2E last"),
  ]);
  const response = await page.goto(`/${slug}`);
  expect(response?.status()).toBe(200);
  await expect(page).toHaveTitle("E2E page | Emergent Investment");
  await expect(page.getByRole("heading", { level: 1, name: "E2E page" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2 })).toHaveText(["E2E first", "E2E last"]);
});

test("a hidden page is not found", async ({ request }) => {
  const slug = address("hidden");
  addPage(slug, [text("E2E secret")], true);
  const response = await request.get(`/${slug}`);
  expect(response.status()).toBe(404);
  expect(await response.text()).not.toContain("E2E secret");
});

test.describe("while the database cannot be reached", () => {
  let gate: Server;
  let site: ChildProcess;
  let siteAddress: string;
  let isOpen = true;

  // A second copy of the site, whose way to the database can be shut.
  test.beforeAll(async () => {
    const { apiUrl, publishableKey, secretKey } = localSupabase();
    gate = createServer((incoming, outgoing) => {
      if (!isOpen) return void incoming.socket.destroy();
      const target = new URL(incoming.url ?? "/", apiUrl);
      const onward = forward(
        target,
        { method: incoming.method, headers: { ...incoming.headers, host: target.host } },
        (answer) => {
          outgoing.writeHead(answer.statusCode ?? 502, answer.headers);
          answer.pipe(outgoing);
        },
      );
      onward.on("error", () => outgoing.destroy());
      incoming.pipe(onward);
    });
    await new Promise<void>((ready) => gate.listen(0, "127.0.0.1", ready));

    const port = 3002;
    siteAddress = `http://localhost:${port}`;
    site = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--port", String(port)], {
      stdio: "ignore",
      env: {
        ...process.env,
        SUPABASE_URL: `http://127.0.0.1:${(gate.address() as AddressInfo).port}`,
        SUPABASE_PUBLISHABLE_KEY: publishableKey,
        SUPABASE_SECRET_KEY: secretKey,
        LOGIN_THROTTLE_SECRET: "FAKE-only-for-tests-on-this-computer",
      },
    });
    await expect
      .poll(async () => (await fetch(siteAddress).catch(() => null))?.status ?? 0, { timeout: 60_000 })
      .toBe(200);
  });

  test.afterAll(() => {
    site?.kill();
    gate?.closeAllConnections();
    gate?.close();
  });

  test("stored pages keep working, and others say so without being stored as not found", async ({
    page,
  }) => {
    const slug = address("outage");
    addPage(slug, [text("E2E back again")]);

    isOpen = false;
    try {
      expect((await page.goto(siteAddress))?.status()).toBe(200);
      await expect(
        page.getByRole("heading", { level: 1, name: "Investment research from Kathmandu." }),
      ).toBeVisible();

      const down = await page.goto(`${siteAddress}/${slug}`);
      expect(down?.status()).toBe(500);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(
        "This page is temporarily unavailable",
      );
    } finally {
      isOpen = true;
    }

    await page.getByRole("link", { name: "Try again" }).click();
    await expect(page.getByRole("heading", { name: "E2E back again" })).toBeVisible();
  });
});
