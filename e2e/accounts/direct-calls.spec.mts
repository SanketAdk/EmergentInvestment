import { expect, type Page, test } from "@playwright/test";
import { lit, queryRows } from "../../scripts/local-supabase.mts";
import { totpCode } from "../../tests/access/totp.mts";
import {
  createPerson,
  enterCode,
  fakeContact,
  heading,
  investorPage,
  logIn,
  loggedActions,
  newVisitor,
  ownerPage,
  type Person,
  removePeople,
} from "./people.mts";

// Server actions can be called by anyone, without the page they belong to. Each
// call here is recorded from a real button, stopped before it is sent, and then
// sent by somebody else.

test.beforeAll(removePeople);
test.afterAll(removePeople);

type Call = { path: string; headers: Record<string, string>; body: string };

const kept = ["next-action", "next-router-state-tree", "content-type", "accept"];

/** Opens a page and records what a button there would send, and stops it. */
async function record(page: Page, path: string, press: () => Promise<void>): Promise<Call> {
  await page.goto(path, { waitUntil: "networkidle" });
  return recordHere(page, press, "stop");
}

async function recordHere(
  page: Page,
  press: () => Promise<void>,
  then: "stop" | "let through",
): Promise<Call> {
  const caught = new Promise<Call>((resolve) => {
    void page.route("**/*", async (route) => {
      const request = route.request();
      const headers = request.headers();
      if (request.method() !== "POST" || !headers["next-action"]) return route.fallback();
      resolve({
        path: new URL(request.url()).pathname,
        headers: Object.fromEntries(kept.flatMap((name) => (headers[name] ? [[name, headers[name]]] : []))),
        // One character per byte.
        body: request.postDataBuffer()?.toString("latin1") ?? "",
      });
      return then === "stop" ? route.abort() : route.continue();
    });
  });
  await press();
  const call = await caught;
  await page.unrouteAll({ behavior: "ignoreErrors" });
  return call;
}

/** Sends a recorded call with this browser's own cookies, or with none. */
async function send(page: Page, call: Call): Promise<string> {
  return page.evaluate(async ({ path, headers, body }) => {
    const bytes = Uint8Array.from(body, (character) => character.charCodeAt(0));
    const response = await fetch(path, { method: "POST", headers, body: bytes, redirect: "manual" });
    return response.text();
  }, call);
}

/** Everything these calls could change. */
function everything(owner: Person, investor: Person): unknown {
  const ids = `(${lit(owner.id)}, ${lit(investor.id)})`;
  return [
    queryRows(`select id, email, phone, full_name, status, must_change_password
      from public.profiles where full_name like 'E2E %' order by id`),
    queryRows(`select id, encrypted_password from auth.users where id in ${ids} order by id`),
    queryRows(`select id, status from auth.mfa_factors where user_id in ${ids} order by id`),
    queryRows(`select id, aal from auth.sessions where user_id = ${lit(owner.id)} order by id`),
    queryRows(`select id from public.activity_log order by id`),
  ];
}

const passwordShape = /\b[a-z2-9]{4}(-[a-z2-9]{4}){3}\b/;

test("the investor actions refuse a visitor, an investor and an owner without the code", async ({ browser }) => {
  const person = await createPerson("owner");
  const target = await createPerson("investor");
  const owner = await ownerPage(browser, person);
  const press = (name: string) => () => owner.getByRole("button", { name }).click();
  const page = `/investors/${target.id}`;
  const added = fakeContact();

  const calls = {
    edit: await record(owner, page, async () => {
      await owner.getByLabel("Name", { exact: true }).fill(`${target.name} edited`);
      await press("Save")();
    }),
    disable: await record(owner, page, press("Disable this account")),
    issue: await record(owner, page, press("Issue new password")),
    add: await record(owner, "/investors/new", async () => {
      await owner.getByLabel("Name").fill(added.name);
      await owner.getByLabel("Email").fill(added.email);
      await press("Add investor")();
    }),
    delete: await record(owner, page, async () => {
      // The name it will have once the first call has been made for real.
      await owner
        .getByLabel("Type the investor's name to delete the account")
        .fill(`${target.name} edited`);
      await press("Delete for good")();
    }),
  };

  const visitor = await newVisitor(browser);
  await visitor.goto("/login");
  const investor = await investorPage(browser, await createPerson("investor"));
  const halfway = await newVisitor(browser);
  await logIn(halfway, "/admin", person.email, person.password);
  await expect(heading(halfway, "Enter your code")).toBeVisible();

  const before = everything(person, target);
  for (const [name, call] of Object.entries(calls)) {
    for (const [who, caller] of Object.entries({ visitor, investor, halfway })) {
      const answer = await send(caller, call);
      expect(answer, `${name} by ${who}`).not.toMatch(passwordShape);
      expect(everything(person, target), `${name} by ${who}`).toEqual(before);
    }
  }

  // The same calls do work for the owner. Otherwise the refusals prove nothing.
  await owner.goto("/investors");
  await send(owner, calls.edit);
  await send(owner, calls.disable);
  expect(await send(owner, calls.issue)).toMatch(passwordShape);
  expect(await send(owner, calls.add)).toMatch(passwordShape);
  await send(owner, calls.delete);
  expect(loggedActions(target.id)).toEqual([
    "investor.edited",
    "investor.disabled",
    "investor.password-issued",
    "investor.deleted",
  ]);
  expect(
    queryRows(`select id from public.profiles where email = ${lit(added.email)}`),
  ).toHaveLength(1);
});

test("authenticators change only after the code, are logged, and the last one stays", async ({ browser }) => {
  const person = await createPerson("owner", { authenticators: 2 });
  const investorPerson = await createPerson("investor");
  const owner = await ownerPage(browser, person);
  const factors = queryRows<{ id: string; friendly_name: string }>(
    `select id, friendly_name from auth.mfa_factors where user_id = ${lit(person.id)} order by friendly_name`,
  );
  const [first, second] = factors;
  if (!first || !second) throw new Error("Expected two authenticators");

  const remove = await record(owner, "/admin/account", () =>
    owner.getByRole("button", { name: "Remove Authenticator 2" }).click(),
  );
  const password = await record(owner, "/admin/account", async () => {
    await owner.getByLabel("Current password").fill(person.password);
    await owner.getByLabel("New password", { exact: true }).fill("a-new-password-1");
    await owner.getByLabel("New password again").fill("a-new-password-1");
    await owner.getByRole("button", { name: "Change password" }).click();
  });

  const visitor = await newVisitor(browser);
  await visitor.goto("/login");
  const investor = await investorPage(browser, investorPerson);
  const halfway = await newVisitor(browser);
  await logIn(halfway, "/admin", person.email, person.password);
  await expect(heading(halfway, "Enter your code")).toBeVisible();

  const refused = async (call: Call, callers: Record<string, Page>) => {
    const before = everything(person, investorPerson);
    for (const [who, caller] of Object.entries(callers)) {
      await send(caller, call);
      expect(everything(person, investorPerson), who).toEqual(before);
    }
  };
  await refused(remove, { visitor, investor, halfway });
  await refused(password, { visitor, investor, halfway });

  // The owner removes one, and is then refused the last one, also directly.
  await owner.goto("/admin/account");
  await owner.getByRole("button", { name: "Remove Authenticator 2" }).click();
  await expect(owner.getByText("Authenticator 2 is removed.")).toBeVisible();
  await expect(owner.getByRole("button", { name: /^Remove/ })).toHaveCount(0);
  expect(loggedActions(second.id)).toEqual(["owner.authenticator-removed"]);
  const last = { ...remove, body: remove.body.replaceAll(second.id, first.id) };
  await refused(last, { owner });

  // Adding a backup: starting and finishing it are both refused to the others.
  const begin = await record(owner, "/admin/account", () =>
    owner.getByRole("button", { name: "Add a backup authenticator" }).click(),
  );
  await refused(begin, { visitor, investor, halfway });

  await owner.goto("/admin/account", { waitUntil: "networkidle" });
  await owner.getByRole("button", { name: "Add a backup authenticator" }).click();
  const key = (await owner.getByText(/^[A-Z2-7]{32,}$/).textContent()) ?? "";
  const confirm = await recordHere(owner, () => enterCode(owner, totpCode(key), "Finish"), "let through");
  await expect(owner.getByText("The authenticator is added.")).toBeVisible();
  await expect(owner.getByRole("button", { name: "Remove Authenticator 2" })).toBeVisible();
  await refused(confirm, { visitor, investor, halfway });

  const added = queryRows<{ id: string }>(
    `select id from auth.mfa_factors where user_id = ${lit(person.id)} and friendly_name = 'Authenticator 2'`,
  )[0];
  expect(loggedActions(added?.id ?? "")).toEqual(["owner.authenticator-added"]);

  // Removing it on the same page brings the button back, and not the old key.
  await owner.getByRole("button", { name: "Remove Authenticator 2" }).click();
  await expect(owner.getByText("Authenticator 2 is removed.")).toBeVisible();
  await expect(owner.getByRole("button", { name: "Add a backup authenticator" })).toBeVisible();
  await expect(owner.getByText("The authenticator is added.")).toHaveCount(0);
  await expect(owner.getByText(key)).toHaveCount(0);
});

test("the login steps refuse a caller who is not at that step", async ({ browser }) => {
  const person = await createPerson("owner");
  const investorPerson = await createPerson("investor");
  const owner = await newVisitor(browser);
  await logIn(owner, "/admin", person.email, person.password);
  await expect(heading(owner, "Enter your code")).toBeVisible();
  const code = await record(owner, "/admin", () => enterCode(owner, totpCode(person.keys[0] ?? "")));

  const investor = await investorPage(browser, investorPerson);
  const password = await record(investor, "/portal/account", async () => {
    await investor.getByLabel("Current password").fill(investorPerson.password);
    await investor.getByLabel("New password", { exact: true }).fill("a-new-password-1");
    await investor.getByLabel("New password again").fill("a-new-password-1");
    await investor.getByRole("button", { name: "Change password" }).click();
  });

  const visitor = await newVisitor(browser);
  await visitor.goto("/login");
  await investor.goto("/portal");
  await owner.goto("/admin");
  const before = everything(person, investorPerson);
  await send(visitor, code);
  await send(investor, code);
  await send(visitor, password);
  await send(owner, password);
  expect(everything(person, investorPerson)).toEqual(before);
});
