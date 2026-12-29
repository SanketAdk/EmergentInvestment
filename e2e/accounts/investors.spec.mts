import { expect, type Page, test } from "@playwright/test";
import { lit, queryRows, randomPassword } from "../../scripts/local-supabase.mts";
import {
  changePassword,
  createPerson,
  fakeContact,
  heading,
  investorPage,
  logIn,
  loggedActions,
  newVisitor,
  ownerPage,
  removePeople,
  sessionCount,
} from "./people.mts";

test.beforeAll(removePeople);
test.afterAll(removePeople);

const shownPassword = async (page: Page) =>
  (await page.getByTestId("temporary-password").textContent()) ?? "";

test("add an investor, who logs in by phone, then by email", async ({ browser }) => {
  const owner = await ownerPage(browser, await createPerson("owner"));
  const contact = fakeContact();
  await owner.getByRole("link", { name: "Add an investor" }).click();
  await owner.getByLabel("Name").fill(contact.name);
  await owner.getByLabel("Email").fill(contact.email.toUpperCase());
  await owner.getByLabel("Mobile number").fill(contact.phone.replace("+977", "+977 "));
  await owner.getByRole("button", { name: "Add investor" }).click();
  const temporary = await shownPassword(owner);
  expect(temporary).toMatch(/^[a-z2-9]{4}(-[a-z2-9]{4}){3}$/);

  // Shown once: not in the address, not in storage, and gone after a refresh.
  expect(owner.url()).toMatch(/\/investors\/new$/);
  const stored = await owner.evaluate(() =>
    JSON.stringify([{ ...localStorage }, { ...sessionStorage }, history.state]),
  );
  expect(stored).not.toContain(temporary);
  await owner.reload();
  await expect(owner.getByRole("button", { name: "Add investor" })).toBeVisible();
  expect(await owner.content()).not.toContain(temporary);
  const log = queryRows(`select * from public.activity_log where target_label = ${lit(contact.name)}`);
  expect(log).toHaveLength(1);
  expect(JSON.stringify(log)).not.toContain(temporary);

  // By phone, in the way people write it, on the temporary password.
  const investor = await newVisitor(browser);
  await logIn(investor, "/login", contact.phone.replace("+", "00"), temporary);
  await expect(heading(investor, "Choose a new password")).toBeVisible();
  for (const path of ["/portal", "/portal/account"]) {
    await investor.goto(path);
    await expect(heading(investor, "Choose a new password")).toBeVisible();
  }
  const password = randomPassword();
  await changePassword(investor, temporary, password, "Temporary password");
  await expect(heading(investor, "Library")).toBeVisible();
  // What it lists depends on what is published. research/portal.spec.mts tests that.
  await expect(investor.getByText(`Welcome, ${contact.name}.`)).toBeVisible();

  await investor.getByRole("button", { name: "Log out" }).click();
  await expect(heading(investor, "Investor Login")).toBeVisible();
  await logIn(investor, "/login", contact.email, password);
  await expect(heading(investor, "Library")).toBeVisible();
});

test("the password is gone when the owner comes back with the Back button", async ({ browser }) => {
  const investor = await createPerson("investor");
  const owner = await ownerPage(browser, await createPerson("owner"));
  await owner.goto(`/investors/${investor.id}`);
  await owner.getByRole("button", { name: "Issue new password" }).click();
  const temporary = await shownPassword(owner);
  await owner.goto("/");
  await owner.goBack();
  await expect(heading(owner, investor.name)).toBeVisible();
  expect(await owner.content()).not.toContain(temporary);
});

test("a new password closes an open portal session", async ({ browser }) => {
  const person = await createPerson("investor");
  const portal = await investorPage(browser, person);
  const owner = await ownerPage(browser, await createPerson("owner"));
  await owner.goto(`/investors/${person.id}`);
  await owner.getByRole("button", { name: "Issue new password" }).click();
  const temporary = await shownPassword(owner);

  expect(sessionCount(person)).toBe(0);
  await portal.goto("/portal");
  await expect(heading(portal, "Investor Login")).toBeVisible();
  await logIn(portal, "/login", person.email, person.password);
  await expect(portal.getByText("Incorrect details.")).toBeVisible();
  await logIn(portal, "/login", person.email, temporary);
  await expect(heading(portal, "Choose a new password")).toBeVisible();
  expect(loggedActions(person.id)).toEqual(["investor.password-issued"]);
});

test("a disabled investor is refused until enabled again", async ({ browser }) => {
  const person = await createPerson("investor");
  const portal = await investorPage(browser, person);
  const owner = await ownerPage(browser, await createPerson("owner"));
  await owner.goto(`/investors/${person.id}`);
  await owner.getByRole("button", { name: "Disable this account" }).click();
  await expect(owner.getByText("Disabled and logged out everywhere.")).toBeVisible();

  await portal.goto("/portal");
  await expect(heading(portal, "Investor Login")).toBeVisible();
  await logIn(portal, "/login", person.email, person.password);
  await expect(portal.getByText("Incorrect details.")).toBeVisible();

  await owner.getByRole("button", { name: "Enable this account" }).click();
  await expect(owner.getByText("Enabled again.")).toBeVisible();
  await logIn(portal, "/login", person.email, person.password);
  await expect(heading(portal, "Library")).toBeVisible();
  expect(loggedActions(person.id)).toEqual(["investor.disabled", "investor.enabled"]);
});

test("edit and delete an investor", async ({ browser }) => {
  const person = await createPerson("investor");
  const other = await createPerson("investor");
  const owner = await ownerPage(browser, await createPerson("owner"));
  await owner.goto(`/investors/${person.id}`);

  await owner.getByLabel("Email").fill(other.email);
  await owner.getByRole("button", { name: "Save" }).click();
  await expect(owner.getByText("Another account uses this email.")).toBeVisible();
  const changed = fakeContact();
  await owner.getByLabel("Name", { exact: true }).fill(changed.name);
  await owner.getByLabel("Email").fill(changed.email);
  await owner.getByRole("button", { name: "Save" }).click();
  await expect(owner.getByText("Saved.")).toBeVisible();
  await expect(heading(owner, changed.name)).toBeVisible();

  const confirm = owner.getByLabel("Type the investor's name to delete the account");
  await confirm.fill(person.name);
  await owner.getByRole("button", { name: "Delete for good" }).click();
  await expect(owner.getByText("This is not the investor's name as shown above.")).toBeVisible();
  await confirm.fill(changed.name);
  await owner.getByRole("button", { name: "Delete for good" }).click();
  await expect(owner).toHaveURL("/investors");
  await expect(owner.getByText(changed.name)).toHaveCount(0);
  expect(queryRows(`select id from auth.users where id = ${lit(person.id)}`)).toEqual([]);
  expect(loggedActions(person.id)).toEqual(["investor.edited", "investor.deleted"]);
});
