import { type Browser, expect, type Page, test } from "@playwright/test";
import { lit, queryRows, randomPassword, runSql } from "../../scripts/local-supabase.mts";
import { totpCode } from "../../tests/access/totp.mts";
import {
  createPerson,
  enterCode,
  heading,
  investorPage,
  logIn,
  newVisitor,
  ownerPage,
  type Person,
  removePeople,
} from "../accounts/people.mts";
import { cleanUp, addLargeHeading, addPage, address, button, newOwner, removePages, upToDate } from "../cms/pages.mts";

/* The dashboard of the managers, and the counting of visits. */

const counted = ["visitor_patterns", "visitor_days", "visitor_months"] as const;
let before: Record<string, string>;

/** The counts of this computer, to put them back at the end. */
const readCounts = () =>
  Object.fromEntries(
    counted.map((table) => [
      table,
      runSql(`select coalesce(json_agg(t), '[]') from private.${table} t;`),
    ]),
  );

test.beforeAll(async () => {
  await removePeople();
  await removePages();
  before = readCounts();
});
test.afterAll(async ({ browser }) => {
  runSql(`
    ${counted
      .map((table) => `delete from private.${table};
        insert into private.${table} select * from json_populate_recordset(null::private.${table}, ${lit(before[table] ?? "[]")});`)
      .join("\n")}
    delete from private.page_views where path like '/e2e-%';
  `);
  // Every stored page shows the menu, so the site is refreshed too.
  await cleanUp(browser);
});

const views = (path: string) =>
  queryRows<{ n: number }>(
    `select coalesce(sum(times), 0)::int as n from private.page_views where path = ${lit(path)}`,
  )[0]?.n;

/** A browser that does not say that it is run by a program, as these all do. */
async function likeAPerson(page: Page): Promise<Page> {
  await page.addInitScript(() => Object.defineProperty(navigator, "webdriver", { get: () => false }));
  return page;
}

/** Opens it, and answers what was reported. */
async function reported(page: Page, path: string): Promise<(string | null)[]> {
  const sent: (string | null)[] = [];
  const listen = (request: { url: () => string; postData: () => string | null }) => {
    if (request.url().endsWith("/count.json")) sent.push(request.postData());
  };
  page.on("request", listen);
  await page.goto(path, { waitUntil: "networkidle" });
  await page.waitForTimeout(1000);
  page.off("request", listen);
  return sent;
}

test("a visit sends the address of the page only, sets no cookie, and staff are not counted", async ({ browser }) => {
  const { page: owner } = await newOwner(browser);
  const slug = address("counted");
  const id = await addPage(owner, "E2E counted", slug);
  const visitor = await likeAPerson(await newVisitor(browser));
  // To the end: its report of a page that is not there must not arrive after publishing.
  expect(await reported(visitor, `/${slug}`)).toHaveLength(1);
  await addLargeHeading(owner, "E2E counted");
  await button(owner, "Publish").click();
  await expect(upToDate(owner)).toBeVisible();
  expect(views(`/${slug}`)).toBe(0);

  expect(await reported(visitor, `/${slug}?private=words#part`)).toEqual([JSON.stringify({ path: `/${slug}` })]);
  await expect(() => expect(views(`/${slug}`)).toBe(1)).toPass();
  expect(await visitor.context().cookies()).toEqual([]);
  expect(await visitor.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);

  // Staff report it like anybody, and are left out by the server.
  await likeAPerson(owner);
  await reported(owner, `/${slug}`);
  // An investor is an ordinary visitor.
  const investor = await likeAPerson(await investorPage(browser, await createPerson("investor")));
  await reported(investor, `/${slug}`);
  await expect(() => expect(views(`/${slug}`)).toBe(2)).toPass();

  // Never in a private area or a preview.
  for (const path of [
    "/admin", `/admin/pages/${id}`, `/admin/pages/${id}/preview`, `/admin/pages/${id}/frame`, "/investors", "/admin/no-such",
  ]) {
    expect(await reported(owner, path), path).toEqual([]);
  }
  for (const path of ["/portal", "/login"]) expect(await reported(investor, path), path).toEqual([]);
  expect(views(`/${slug}`)).toBe(2);
});

test("a program and another site are not counted, and learn nothing", async ({ browser }) => {
  const visitor = await newVisitor(browser);
  const seen = queryRows("select * from private.page_views order by day, path");
  const send = (data: string, headers: Record<string, string>) =>
    visitor.request.post("/count.json", { data, headers: { "content-type": "application/json", ...headers } });
  const here = { origin: "http://localhost:3000" };
  for (const [data, headers] of [
    ['{"path":"/"}', { ...here, "user-agent": "Googlebot/2.1" }],
    ['{"path":"/"}', { origin: "https://evil.example.com" }],
    ['{"path":"/admin"}', here],
    ['{"path":"/","who":"x"}', here],
    ["not json", here],
    [`{"path":"/${"x".repeat(500)}"}`, here],
  ] as const) {
    const answer = await send(data, headers);
    expect(answer.status(), data).toBe(204);
    expect(answer.headers()["set-cookie"]).toBeUndefined();
  }
  expect(queryRows("select * from private.page_views order by day, path")).toEqual(seen);
});

const logins = (person: Person) =>
  queryRows<{ outcome: string; entrance: string; device: string }>(
    `select outcome, entrance, device from public.login_records where account = ${lit(person.id)} order by id`,
  );

test("logins are noted, for staff only after the code, and what was typed is not kept", async ({ browser }) => {
  const person = await createPerson("owner");
  const page = await newVisitor(browser);
  const wrong = randomPassword();
  await logIn(page, "/admin", person.username, wrong);
  await expect(page.getByText("Incorrect details.")).toBeVisible();
  await logIn(page, "/admin", person.username, person.password);
  await expect(heading(page, "Enter your code")).toBeVisible();
  expect(logins(person).map(({ outcome }) => outcome)).toEqual(["password"]);
  const code = totpCode(person.keys[0] ?? "");
  await enterCode(page, code === "000000" ? "111111" : "000000");
  await expect(page.getByLabel("Code from your authenticator app")).toHaveAttribute("aria-invalid", "true");
  await enterCode(page, totpCode(person.keys[0] ?? ""));
  await expect(heading(page, "Website")).toBeVisible();
  expect(logins(person).map(({ outcome }) => outcome)).toEqual(["password", "code", "ok"]);
  expect(logins(person)[0]).toMatchObject({ entrance: "staff", device: expect.stringMatching(/, computer$/) });

  const investor = await createPerson("investor");
  await investorPage(browser, investor);
  expect(logins(investor).map(({ outcome }) => outcome)).toEqual(["ok"]);

  const unknown = `e2e-nobody-${Date.now()}@example.com`;
  const stranger = await newVisitor(browser);
  await logIn(stranger, "/login", unknown, wrong);
  await expect(stranger.getByText("Incorrect details.")).toBeVisible();
  const all = JSON.stringify([
    queryRows("select * from public.login_records"),
    queryRows("select * from public.activity_log"),
  ]);
  for (const secret of [wrong, unknown, person.password, investor.password]) expect(all).not.toContain(secret);

  await page.goto("/admin/dashboard/logins?who=staff");
  await expect(page.getByRole("cell", { name: person.name }).first()).toBeVisible();
  await expect(page.getByRole("cell", { name: "Failed: authenticator code" }).first()).toBeVisible();
  await expect(page.getByRole("cell", { name: investor.name })).toHaveCount(0);
  await page.goto("/admin/dashboard/logins?who=unknown&show=failed");
  await expect(page.getByRole("cell", { name: "Unknown account" }).first()).toBeVisible();
});

const paths = ["/admin/dashboard", "/admin/dashboard/logins", "/admin/dashboard/activity"];
const link = (page: Page) => page.getByRole("navigation").getByRole("link", { name: "Dashboard" });

async function callers(browser: Browser): Promise<Page[]> {
  return [
    await newVisitor(browser),
    await investorPage(browser, await createPerson("investor")),
    await ownerPage(browser, await createPerson("employee")),
  ];
}

test("the dashboard is there for managers, and not found for everybody else", async ({ browser }) => {
  for (const page of await callers(browser)) {
    await expect(link(page)).toHaveCount(0);
    for (const path of [...paths, "/admin/activity"]) {
      expect((await page.goto(path))?.status(), path).toBe(404);
      await expect(heading(page, "Page not found")).toBeVisible();
    }
  }
  for (const role of ["owner", "superadmin"] as const) {
    const page = await ownerPage(browser, await createPerson(role));
    await link(page).click();
    await expect(heading(page, "Traffic")).toBeVisible();
    await expect(page.getByRole("row")).toHaveCount(13);
    for (const name of ["Logins", "Activity"]) {
      await page.getByRole("link", { name, exact: true }).click();
      await expect(heading(page, name)).toBeVisible();
    }
  }
});
