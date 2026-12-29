import { expect, test } from "@playwright/test";
import { lit, randomPassword, runSql, tokenClient } from "../../scripts/local-supabase.mts";
import { totpCode } from "../../tests/access/totp.mts";
import {
  accessToken,
  changePassword,
  createPerson,
  enterCode,
  fakeContact,
  heading,
  investorPage,
  logIn,
  newVisitor,
  ownerPage,
  removePeople,
  sessionCookies,
  sessionCount,
} from "./people.mts";

const incorrect = "Incorrect details. Check them and try again.";
const tooMany = "Too many attempts. Wait 15 minutes, then try again.";

test.beforeAll(removePeople);
test.afterAll(removePeople);

test("the owner's first login: password, then authenticator, then the area", async ({ browser }) => {
  const owner = await createPerson("owner", { mustChange: true, authenticators: 0 });
  const page = await newVisitor(browser);
  await logIn(page, "/investors", owner.email, owner.password);

  await expect(heading(page, "Choose a new password")).toBeVisible();
  // The other area and the inner pages lead to the same step.
  await page.goto("/investors/new");
  await expect(heading(page, "Choose a new password")).toBeVisible();
  const password = randomPassword();
  await changePassword(page, owner.password, password, "Temporary password");

  await expect(heading(page, "Set up your authenticator")).toBeVisible();
  await page.getByRole("button", { name: "Show the QR code" }).click();
  await expect(page.getByAltText("QR code for your authenticator app")).toBeVisible();
  const key = (await page.getByText(/^[A-Z2-7]{32,}$/).textContent()) ?? "";
  const right = totpCode(key);
  await enterCode(page, right === "000000" ? "111111" : "000000", "Finish");
  await expect(page.getByText("That code is not correct.")).toBeVisible();
  await enterCode(page, totpCode(key), "Finish");
  await expect(heading(page, "Investors")).toBeVisible();

  // The same login opens the other area. The next login asks for a code.
  await page.goto("/admin");
  await expect(heading(page, "Website")).toBeVisible();
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(heading(page, "Owner login")).toBeVisible();
  await logIn(page, "/admin", owner.email, password);
  await expect(heading(page, "Enter your code")).toBeVisible();
  await enterCode(page, totpCode(key));
  await expect(heading(page, "Website")).toBeVisible();
});

test("an owner with an authenticator passes its code before anything else", async ({ browser }) => {
  const owner = await createPerson("owner", { mustChange: true });
  const page = await newVisitor(browser);
  await logIn(page, "/admin", owner.email, owner.password);
  await expect(heading(page, "Enter your code")).toBeVisible();
  await enterCode(page, totpCode(owner.keys[0] ?? ""));
  await expect(heading(page, "Choose a new password")).toBeVisible();
});

test("each entrance refuses the other one's details", async ({ browser }) => {
  const owner = await createPerson("owner");
  const investor = await createPerson("investor");
  const page = await newVisitor(browser);
  for (const [path, person] of [
    ["/admin", investor],
    ["/investors", investor],
    ["/login", owner],
  ] as const) {
    await logIn(page, path, person.email, person.password);
    await expect(page.getByRole("alert").filter({ hasText: incorrect })).toBeVisible();
    expect(await sessionCookies(page.context())).toEqual([]);
    expect(sessionCount(person)).toBe(0);
  }
});

test("an investor's session opens nothing of the owner's", async ({ browser }) => {
  const page = await investorPage(browser, await createPerson("investor"));
  for (const path of ["/admin", "/admin/account", "/investors", "/investors/new"]) {
    await page.goto(path);
    await expect(heading(page, "Owner login")).toBeVisible();
  }
});

test("an unknown account reaches the limit after as many tries as a real one", async ({ browser }) => {
  const real = await createPerson("investor");
  const unknown = fakeContact();
  const triesUntilLimit = async (name: string) => {
    const page = await newVisitor(browser);
    for (let tries = 1; tries <= 10; tries++) {
      await logIn(page, "/login", name, "wrong-password-1");
      const alert = page.getByRole("alert").filter({ hasText: /Incorrect|Too many/ });
      await expect(alert).toBeVisible();
      if ((await alert.textContent())?.includes(tooMany)) return tries;
      await expect(alert).toContainText(incorrect);
    }
    return 0;
  };
  expect(await triesUntilLimit(real.email)).toBe(6);
  expect(await triesUntilLimit(unknown.email)).toBe(6);
  expect(await triesUntilLimit(real.phone)).toBe(6);
  expect(await triesUntilLimit(unknown.phone)).toBe(6);
});

test("changing a password logs out another browser and not this one", async ({ browser }) => {
  const investor = await createPerson("investor");
  const here = await investorPage(browser, investor);
  const elsewhere = await investorPage(browser, investor);

  await here.goto("/portal/account");
  await changePassword(here, "not-the-password-1", randomPassword(), "Current password");
  await expect(here.getByText("Your current password is not correct.")).toBeVisible();
  await changePassword(here, investor.password, randomPassword(), "Current password");
  await expect(here.getByText("Your password is changed.")).toBeVisible();

  await here.goto("/portal");
  await expect(heading(here, "Library")).toBeVisible();
  await elsewhere.goto("/portal");
  await expect(elsewhere).toHaveURL("/login");
  expect(sessionCount(investor)).toBe(1);
});

test("the owner keeps the authenticator step after changing their password", async ({ browser }) => {
  const owner = await createPerson("owner");
  const here = await ownerPage(browser, owner);
  const elsewhere = await ownerPage(browser, owner);

  await here.goto("/admin/account");
  await changePassword(here, owner.password, randomPassword(), "Current password");
  await expect(here.getByText("Your password is changed.")).toBeVisible();

  await here.goto("/investors");
  await expect(heading(here, "Investors")).toBeVisible();
  await elsewhere.goto("/investors");
  await expect(heading(elsewhere, "Owner login")).toBeVisible();
});

test("logging out deletes the session in the database", async ({ browser }) => {
  const investor = await createPerson("investor");
  const page = await investorPage(browser, investor);
  const cookies = await page.context().cookies();
  const oldToken = tokenClient(await accessToken(page.context()));
  expect((await oldToken.from("profiles").select("id")).data).toHaveLength(1);

  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL("/login");
  expect(await sessionCookies(page.context())).toEqual([]);
  expect(sessionCount(investor)).toBe(0);
  expect((await oldToken.from("profiles").select("id")).data).toEqual([]);

  // Putting the old cookies back does not help either.
  const thief = await newVisitor(browser);
  await thief.context().addCookies(cookies);
  await thief.goto("/portal");
  await expect(thief).toHaveURL("/login");
});

test("logging out works when the session has already been ended", async ({ browser }) => {
  const investor = await createPerson("investor");
  const page = await investorPage(browser, investor);
  // What a new password or a disabled account does while the portal is open.
  runSql(`delete from auth.sessions where user_id = ${lit(investor.id)};`);
  expect(await sessionCookies(page.context())).not.toEqual([]);

  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL("/login");
  await expect(heading(page, "Investor Login")).toBeVisible();
  expect(await sessionCookies(page.context())).toEqual([]);
});

test("private pages are never stored, and run only scripts with a new nonce", async ({ browser }) => {
  const owner = await ownerPage(browser, await createPerson("owner"));
  const investor = await investorPage(browser, await createPerson("investor"));
  const visitor = await newVisitor(browser);
  const nonces = new Set<string>();
  const visits = [
    [visitor, "/login"], [visitor, "/admin"], [visitor, "/investors"],
    [investor, "/portal"], [investor, "/portal/account"],
    [owner, "/admin"], [owner, "/admin/account"], [owner, "/investors"], [owner, "/investors/new"],
  ] as const;

  for (const [page, path] of visits) {
    const problems: string[] = [];
    const note = (text: string) => problems.push(`${path}: ${text}`);
    page.removeAllListeners("console");
    page.on("console", (message) => {
      if (message.type() === "error") note(message.text());
    });
    await page.setViewportSize({ width: 375, height: 812 });
    const response = await page.goto(path, { waitUntil: "networkidle" });
    const headers = response?.headers() ?? {};
    expect(headers["cache-control"]).toContain("no-store");

    const scripts = headers["content-security-policy"]?.match(/script-src [^;]*/)?.[0] ?? "";
    expect(scripts).not.toContain("unsafe-inline");
    const nonce = scripts.match(/'nonce-([^']+)'/)?.[1] ?? "";
    expect(nonce).not.toBe("");
    expect(nonces.has(nonce)).toBe(false);
    nonces.add(nonce);

    const extra = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(extra, `${path} scrolls sideways`).toBe(0);
    // Includes anything the policy blocked.
    expect(problems).toEqual([]);
  }

  for (const { httpOnly, secure, sameSite } of await sessionCookies(owner.context())) {
    expect({ httpOnly, secure, sameSite }).toEqual({ httpOnly: true, secure: true, sameSite: "Lax" });
  }
});

test("Investor Login on the site loads the stricter page in full", async ({ browser }) => {
  const page = await newVisitor(browser);
  await page.goto("/");
  const loaded = page.waitForRequest((request) => request.isNavigationRequest());
  // By its address: the owner can change its label.
  await page.locator('nav a[href="/login"]:visible').click();
  expect((await loaded).url()).toMatch(/\/login$/);
});
