// Obviously fake people for the browser tests. Local database only.
import { randomInt, randomUUID } from "node:crypto";
import { type Browser, type BrowserContext, expect, type Page } from "@playwright/test";
import {
  adminClient,
  insertProfile,
  lit,
  queryRows,
  randomPassword,
  runSql,
  visitorClient,
} from "../../scripts/local-supabase.mts";
import { change, made, record, sqlList } from "../made.mts";
import { totpCode } from "../../tests/access/totp.mts";

export type Person = {
  id: string;
  name: string;
  email: string;
  phone: string;
  /** Staff have one. */
  username: string;
  password: string;
  /** One key per registered authenticator. */
  keys: string[];
};

const digits = (count: number) => Array.from({ length: count }, () => randomInt(10)).join("");

export function fakeContact() {
  // 000 is not a Nepali prefix, so this can never be a real number.
  const phone = `+977000${digits(7)}`;
  const email = record("people", `e2e-${randomUUID()}@example.com`);
  return { name: `E2E Person ${digits(6)}`, email, phone };
}

/** Everyone these tests made, also through the site itself, and nobody else. */
export function removePeople(): void {
  const people = `select id from public.profiles where email in (${sqlList(made().people)})`;
  // Failed logins of unknown accounts have no name, so those since the tests began.
  const { lastLogin } = made();
  runSql(`
    delete from public.login_records where account in (${people}) or name like 'E2E Person %'
      ${lastLogin === undefined ? "" : `or (account is null and id > ${lastLogin})`};
    delete from public.activity_log
      where actor in (${people}) or target_id in (select id::text from (${people}) p);
    delete from auth.users where id in (${people});
  `);
  const [newest] = queryRows<{ id: number }>("select coalesce(max(id), 0) as id from public.login_records");
  // Called before and after the tests of each file.
  change({ people: [], lastLogin: lastLogin === undefined ? (newest?.id ?? 0) : undefined });
}

export async function createPerson(
  role: "superadmin" | "owner" | "employee" | "investor",
  { mustChange = false, authenticators = role === "investor" ? 0 : 1 } = {},
): Promise<Person> {
  const admin = adminClient();
  const id = randomUUID();
  const contact = fakeContact();
  const username = `e2e${id.replaceAll("-", "").slice(0, 20)}`;
  const person: Person = { id, ...contact, username, password: randomPassword(), keys: [] };
  const loginEmail = role === "owner" ? person.email : `${id}@logins.emergentinvestment.com`;

  const created = await admin.auth.admin.createUser({
    id,
    email: loginEmail,
    password: person.password,
    email_confirm: true,
  });
  if (created.error) throw created.error;
  insertProfile({
    id,
    role,
    name: person.name,
    username: role === "investor" ? null : username,
    email: person.email,
    phone: person.phone,
    mustChange,
  });

  if (authenticators > 0) {
    const client = visitorClient();
    const signedIn = await client.auth.signInWithPassword({
      email: loginEmail,
      password: person.password,
    });
    if (signedIn.error) throw signedIn.error;
    for (let number = 1; number <= authenticators; number++) {
      const added = await client.auth.mfa.enroll({
        factorType: "totp",
        friendlyName: `Authenticator ${number}`,
      });
      if (added.error) throw added.error;
      if (added.data.type !== "totp") throw new Error("Expected a TOTP factor");
      const code = totpCode(added.data.totp.secret);
      const passed = await client.auth.mfa.challengeAndVerify({ factorId: added.data.id, code });
      if (passed.error) throw passed.error;
      person.keys.push(added.data.totp.secret);
    }
    runSql(`delete from auth.sessions where user_id = ${lit(id)};`);
  }
  return person;
}

/** A separate browser, with an address of its own so that tests never share a limit. */
export async function newVisitor(browser: Browser): Promise<Page> {
  const address = `10.${randomInt(256)}.${randomInt(256)}.${randomInt(1, 255)}`;
  const context = await browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": address } });
  return context.newPage();
}

export async function logIn(page: Page, path: string, name: string, password: string) {
  await page.goto(path);
  await page.getByLabel(/^(Email|Username)/).fill(name);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
}

export async function enterCode(page: Page, code: string, button = "Continue") {
  await page.getByLabel("Code from your authenticator app").fill(code);
  await page.getByRole("button", { name: button }).click();
}

export async function investorPage(browser: Browser, person: Person): Promise<Page> {
  const page = await newVisitor(browser);
  await logIn(page, "/login", person.email, person.password);
  await expect(page).toHaveURL("/portal");
  return page;
}

/** For any member of staff. */
export async function ownerPage(browser: Browser, owner: Person): Promise<Page> {
  const page = await newVisitor(browser);
  await logIn(page, "/investors", owner.email, owner.password);
  await expect(heading(page, "Enter your code")).toBeVisible();
  await enterCode(page, totpCode(owner.keys[0] ?? ""));
  await expect(heading(page, "Investors")).toBeVisible();
  return page;
}

export const heading = (page: Page, name: string) =>
  page.getByRole("heading", { level: 1, name, exact: true });

export async function changePassword(page: Page, current: string, next: string, label: string) {
  await page.getByLabel(label).fill(current);
  await page.getByLabel("New password", { exact: true }).fill(next);
  await page.getByLabel("New password again").fill(next);
  await page.getByRole("button", { name: "Change password" }).click();
}

export async function sessionCookies(context: BrowserContext) {
  return (await context.cookies()).filter(({ name }) => /^sb-.*-auth-token/.test(name));
}

/** The access token inside the httpOnly cookies, as someone who stole them would read it. */
export async function accessToken(context: BrowserContext): Promise<string> {
  const joined = (await sessionCookies(context))
    .sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true }))
    .map(({ value }) => value)
    .join("");
  const json = Buffer.from(joined.replace(/^base64-/, ""), "base64url").toString("utf8");
  return (JSON.parse(json) as { access_token: string }).access_token;
}

export const sessionCount = (person: Person) =>
  queryRows(`select id from auth.sessions where user_id = ${lit(person.id)}`).length;

/**
 * Without draft saves and files opened by staff: how many entries those make
 * depends on the hour. tests/access/activity.test.ts tests both.
 */
export const loggedActions = (targetId: string) =>
  queryRows<{ action: string }>(
    `select action from public.activity_log where target_id = ${lit(targetId)}
      and action not like '%.draft-saved' and action not like 'file.%' order by id`,
  ).map(({ action }) => action);
