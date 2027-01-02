import { type Browser, expect, type Page, test } from "@playwright/test";
import { changeProfile, lit, queryRows, runSql } from "../../scripts/local-supabase.mts";
import { totpCode } from "../../tests/access/totp.mts";
import { button } from "../cms/pages.mts";
import { allMail, codeIn, mailTo, nextMail, startMail, stopMail } from "./mail.mts";
import {
  createPerson,
  enterCode,
  fakeContact,
  heading,
  investorPage,
  loggedActions,
  logIn,
  newVisitor,
  ownerPage,
  type Person,
  removePeople,
  sessionCookies,
  sessionCount,
} from "./people.mts";

/* A forgotten password of staff, and the email that the code goes to. */

test.beforeAll(async () => {
  await removePeople();
  await startMail();
});
test.afterAll(async () => {
  await stopMail();
  await removePeople();
});

const next = "New-password-for-tests-1";
const notRight = /^(Error: )?This code is not correct, or it does not work any more\./;

const confirmed = (person: Person) =>
  runSql(`insert into private.confirmed_emails (account, email) values (${lit(person.id)}, ${lit(person.email)});`);

async function ask(browser: Browser, name: string): Promise<Page> {
  const page = await newVisitor(browser);
  await page.goto("/admin");
  await page.getByRole("link", { name: "Forgotten your password?" }).click();
  await expect(heading(page, "Forgotten your password?")).toBeVisible();
  await page.getByLabel("Username or email").fill(name);
  await button(page, "Send code").click();
  await expect(page.getByText("Look in your email now.")).toBeVisible();
  return page;
}

async function setPassword(page: Page, code: string, password = next) {
  await page.getByLabel("Code from the email").fill(code);
  await page.getByLabel("New password", { exact: true }).fill(password);
  await page.getByLabel("New password again").fill(password);
  await button(page, "Set new password").click();
}

const refused = async (page: Page) => {
  await expect(page.getByText(notRight)).toBeVisible();
  await expect(button(page, "Set new password")).toBeEnabled();
};
const wrongOf = (code: string) => String((Number(code) + 1) % 10 ** code.length).padStart(code.length, "0");

for (const role of ["superadmin", "owner", "employee"] as const) {
  test(`a code by email gives the ${role} a new password, and the authenticator stays needed`, async ({ browser }) => {
    const person = await createPerson(role);
    confirmed(person);
    const before = await ownerPage(browser, person);
    const page = await ask(browser, role === "employee" ? person.username : person.email.toUpperCase());
    const code = codeIn(await nextMail(person.email));

    await setPassword(page, wrongOf(code));
    await refused(page);
    await setPassword(page, code);
    await expect(page.getByText(/^Your new password is set/)).toBeVisible();

    // Nobody is logged in by it, and every older session has ended.
    expect(await sessionCookies(page.context())).toEqual([]);
    expect(sessionCount(person)).toBe(0);
    await before.goto("/admin/pages");
    await expect(before).toHaveURL("/admin");
    await expect(heading(before, "Staff login")).toBeVisible();

    await logIn(page, "/admin", person.email, person.password);
    await expect(page.getByText(/^Incorrect details\./)).toBeVisible();
    await logIn(page, "/admin", person.email, next);
    await expect(heading(page, "Enter your code")).toBeVisible();
    for (const path of ["/admin/pages", "/investors", "/admin/account", "/investors/research"]) {
      const answer = await page.request.get(path);
      expect(await answer.text(), path).not.toMatch(/<h1[^>]*>(Pages|Investors|Your account|Exclusive)/);
    }
    await page.goto("/admin");
    await enterCode(page, totpCode(person.keys[0] ?? ""));
    await expect(heading(page, "Website")).toBeVisible();

    const notice = await nextMail(person.email, 1);
    expect(notice.subject).toBe("Your password was changed");
    expect(loggedActions(person.id)).toEqual(["own.password-reset"]);
    const log = queryRows(`select l::text from public.activity_log l where target_id = ${lit(person.id)}`);
    for (const secret of [code, next]) expect(JSON.stringify([log, notice])).not.toContain(secret);
  });
}

test("everybody else gets the same answer, as fast, and no email", async ({ browser }) => {
  test.setTimeout(120_000);
  const person = await createPerson("employee");
  confirmed(person);
  const unconfirmed = await createPerson("employee");
  const investor = await createPerson("investor");
  confirmed(investor);
  const withoutApp = await createPerson("owner", { authenticators: 0 });
  confirmed(withoutApp);
  const disabled = await createPerson("owner");
  confirmed(disabled);
  changeProfile(disabled.id, { status: "disabled" });
  const nobody = fakeContact();

  const others = { unconfirmed, investor, withoutApp, disabled, nobody };
  const seen: Record<string, { text: string; asked: number; refused: number }> = {};
  for (const [name, { email }] of Object.entries({ person, ...others })) {
    const page = await newVisitor(browser);
    await page.goto("/admin/forgotten");
    await page.getByLabel("Username or email").fill(email);
    const times: number[] = [];
    for (let count = 0; count < 3; count++) {
      const answer = page.waitForResponse((response) => response.request().method() === "POST");
      const since = performance.now();
      await page.getByRole("button", { name: count === 0 ? "Send code" : "Send another code" }).click();
      await (await answer).finished();
      times.push(performance.now() - since);
      await expect(button(page, "Send another code")).toBeEnabled();
    }
    const since = performance.now();
    await setPassword(page, "00000000");
    await refused(page);
    seen[name] = {
      text: (await page.locator("main").innerText()).replace(/\s+/g, " "),
      asked: Math.min(...times),
      refused: performance.now() - since,
    };
  }
  const real = seen.person;
  if (!real) throw new Error("Not measured");
  for (const [name, { text, asked, refused: slow }] of Object.entries(seen)) {
    expect(text, name).toBe(real.text);
    expect(Math.abs(asked - real.asked), `${name}: time to the first answer`).toBeLessThan(150);
    expect(slow, `${name}: time to a refusal`).toBeGreaterThan(2000);
    expect(Math.abs(slow - real.refused), `${name}: time to a refusal`).toBeLessThan(600);
  }
  await expect.poll(() => mailTo(person.email).length).toBe(3);
  for (const { email } of Object.values(others)) expect(mailTo(email)).toEqual([]);
});

test("a code that was guessed, used, replaced, too old, or belongs to somebody else does nothing", async ({ browser }) => {
  test.setTimeout(120_000);
  const [one, two] = [await createPerson("employee"), await createPerson("owner")];
  confirmed(one);
  confirmed(two);

  // Five wrong guesses, and then the right code.
  const guessed = await ask(browser, one.email);
  const first = codeIn(await nextMail(one.email));
  for (let count = 0; count < 5; count++) {
    await setPassword(guessed, wrongOf(first));
    await refused(guessed);
  }
  await setPassword(guessed, first);
  await refused(guessed);

  // Replaced by a newer one, and the newer one in another browser.
  const older = await ask(browser, one.email);
  const second = codeIn(await nextMail(one.email, 1));
  const newer = await ask(browser, one.email);
  const third = codeIn(await nextMail(one.email, 2));
  for (const code of [second, third]) {
    await setPassword(older, code);
    await refused(older);
  }
  // For another account.
  const other = await ask(browser, two.email);
  await setPassword(other, third);
  await refused(other);
  // Too old, whatever Supabase Auth says.
  const old = codeIn(await nextMail(two.email));
  runSql(`update private.recoveries set started_at = now() - interval '601 seconds' where account = ${lit(two.id)};`);
  await setPassword(other, old);
  await refused(other);

  // The right one still works, and not a second time.
  const cookies = await newer.context().cookies();
  await setPassword(newer, third);
  await expect(newer.getByText(/^Your new password is set/)).toBeVisible();
  const again = await ask(browser, fakeContact().email);
  await again.context().addCookies(cookies);
  await setPassword(again, third, "Another-password-for-tests-2");
  await refused(again);
  await logIn(again, "/admin", one.email, next);
  await expect(heading(again, "Enter your code")).toBeVisible();
  // Nobody else was touched.
  const untouched = await newVisitor(browser);
  await logIn(untouched, "/admin", two.email, two.password);
  await expect(heading(untouched, "Enter your code")).toBeVisible();
  expect(loggedActions(two.id)).toEqual([]);
});

test("a changed request cannot choose the address, and investors have no such page", async ({ browser }) => {
  const person = await createPerson("employee");
  confirmed(person);
  const evil = fakeContact().email;
  const page = await newVisitor(browser);
  await page.goto("/admin/forgotten");
  await page.getByLabel("Username or email").fill(person.email);
  // More fields, and the same field twice.
  await page.locator("form").evaluate((form, address) => {
    for (const name of ["email", "to", "address", "identifier"]) {
      const input = document.createElement("input");
      Object.assign(input, { type: "hidden", name, value: address });
      form.append(input);
    }
  }, evil);
  await button(page, "Send code").click();
  await nextMail(person.email);
  expect(mailTo(evil)).toEqual([]);

  const visitor = await newVisitor(browser);
  for (const typed of [`${person.email},${evil}`, `${person.email}\n${evil}`, `${person.email} ${evil}`]) {
    await visitor.goto("/admin/forgotten");
    await visitor.getByLabel("Username or email").evaluate((input: HTMLInputElement, text) => {
      input.value = text;
    }, typed);
    await button(visitor, "Send code").click();
    await expect(visitor.getByText("Look in your email now.")).toBeVisible();
  }
  expect(mailTo(evil)).toEqual([]);
  expect(mailTo(person.email)).toHaveLength(1);

  await visitor.goto("/login");
  await expect(visitor.getByText(/Contact us/).first()).toBeVisible();
  await expect(visitor.getByRole("link", { name: "Forgotten your password?" })).toHaveCount(0);
});

test("an email is changed by its owner after password, app code and a code from the new address", async ({ browser }) => {
  const person = await createPerson("employee");
  const page = await ownerPage(browser, person);
  const begin = async (email: string, password: string, code: string) => {
    await page.getByLabel("Email", { exact: true }).fill(email);
    await page.getByLabel("Your current password").fill(password);
    await page.locator("#email-app-code").fill(code);
    await button(page, "Send a code to this email").click();
  };
  const app = () => totpCode(person.keys[0] ?? "");
  const stored = () =>
    queryRows<{ email: string }>(`select email from public.profiles where id = ${lit(person.id)}`)[0]?.email;

  // First the address that is there already.
  await page.goto("/admin/account");
  await expect(page.getByText("This email is not confirmed yet.")).toBeVisible();
  await button(page, "Confirm or change email").click();
  await begin(person.email, "wrong-password", app());
  await expect(page.getByText(/Your current password is not correct\./)).toBeVisible();
  await begin(person.email, person.password, "000000");
  await expect(page.getByText(/That code is not correct\./)).toBeVisible();
  expect(mailTo(person.email)).toEqual([]);
  await begin(person.email, person.password, app());
  const first = codeIn(await nextMail(person.email));
  await page.getByLabel("Code from the email").fill(wrongOf(first));
  await button(page, "Confirm email").click();
  await expect(page.getByText(/This code is not correct\./)).toBeVisible();
  await page.getByLabel("Code from the email").fill(first);
  await button(page, "Confirm email").click();
  await expect(page.getByText("The email is confirmed.", { exact: true })).toBeVisible();
  await expect(page.getByText("This email is confirmed.")).toBeVisible();

  // Then another one, while a code for a new password is on its way to the old.
  const waiting = await ask(browser, person.email);
  const recovery = codeIn(await nextMail(person.email, 1));
  const other = fakeContact().email;
  await button(page, "Change email").click();
  await begin(other, person.password, app());
  const second = codeIn(await nextMail(other));
  expect(stored()).toBe(person.email);
  await page.getByLabel("Code from the email").fill(second);
  await button(page, "Confirm email").click();
  await expect(page.getByText(other)).toBeVisible();
  expect(stored()).toBe(other);
  expect((await nextMail(person.email, 2)).subject).toBe("The email of your account was changed");
  await setPassword(waiting, recovery);
  await refused(waiting);

  // The old address gets nothing any more.
  const before = allMail().length;
  await ask(browser, person.email);
  await ask(browser, other);
  await nextMail(other, 1);
  expect(mailTo(person.email)).toHaveLength(3);
  expect(allMail()).toHaveLength(before + 1);
  expect(loggedActions(person.id)).toEqual(["own.email-confirmed", "staff.edited", "own.email-confirmed"]);
});

test("the owner changes the email of an employee with their own password, and an authenticator is reset by the one above", async ({
  browser,
}) => {
  const [owner, employee, superadmin] = [
    await createPerson("owner"), await createPerson("employee"), await createPerson("superadmin"),
  ];
  const page = await ownerPage(browser, owner);
  const other = fakeContact().email;
  await page.goto(`/admin/staff/${employee.id}`);
  // The name alone goes without all this, and cannot carry an email.
  await expect(page.getByLabel("Email", { exact: true })).toHaveCount(0);
  await button(page, "Confirm or change email").click();
  await page.getByLabel("Email", { exact: true }).fill(other);
  await page.getByLabel("Your own password").fill(owner.password);
  await page.locator("#email-app-code").fill(totpCode(owner.keys[0] ?? ""));
  await button(page, "Send a code to this email").click();
  const mail = await nextMail(other);
  expect(mail.text).toContain(owner.name);
  await page.getByLabel("Code from the email").fill(codeIn(mail));
  await button(page, "Confirm email").click();
  await expect(page.getByText("This email is confirmed.")).toBeVisible();
  await nextMail(employee.email);

  // Lost authenticators: the owner for an employee, the superadmin for the owner.
  await button(page, "Reset authenticator and password").click();
  await expect(page.getByText(/shown only once|only now|once/i).first()).toBeVisible();
  expect(queryRows(`select 1 from auth.mfa_factors where user_id = ${lit(employee.id)}`)).toEqual([]);
  for (const id of [superadmin.id, owner.id]) {
    expect((await page.request.get(`/admin/staff/${id}`)).status()).toBe(404);
  }
  const above = await ownerPage(browser, superadmin);
  await above.goto(`/admin/staff/${owner.id}`);
  await button(above, "Reset authenticator and password").click();
  await expect.poll(() => queryRows(`select 1 from auth.mfa_factors where user_id = ${lit(owner.id)}`)).toEqual([]);
  expect((await above.request.get(`/admin/staff/${superadmin.id}`)).status()).toBe(404);

  // Without an authenticator there is no code by email, also to a confirmed address.
  const count = mailTo(other).length;
  await ask(browser, other);
  await new Promise((resolve) => setTimeout(resolve, 1500));
  expect(mailTo(other)).toHaveLength(count);
});

test("an investor session does not open or change anything here", async ({ browser }) => {
  const investor = await investorPage(browser, await createPerson("investor"));
  await investor.goto("/admin/account");
  await expect(heading(investor, "Staff login")).toBeVisible();
  await expect(investor.getByText("Confirm or change email")).toHaveCount(0);
});
