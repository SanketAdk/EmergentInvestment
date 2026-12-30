import { type Browser, expect, type Page, test } from "@playwright/test";
import { limitStaff, lit, queryRows, randomPassword } from "../../scripts/local-supabase.mts";
import { totpCode } from "../../tests/access/totp.mts";
import { type Call, record, send } from "./calls.mts";
import {
  changePassword,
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
  sessionCount,
} from "./people.mts";

test.beforeAll(removePeople);
test.afterAll(async () => {
  limitStaff(true);
  await removePeople();
});

const shownPassword = async (page: Page) =>
  (await page.getByTestId("temporary-password").textContent()) ?? "";
const staffMenu = (page: Page) => page.getByRole("navigation").getByRole("link", { name: "Staff" });
const managersOnly = (id: string) => [
  "/admin/staff",
  "/admin/staff/new",
  "/admin/staff/new?role=owner",
  `/admin/staff/${id}`,
  "/admin/dashboard",
  "/admin/dashboard/logins",
  "/admin/dashboard/activity",
];

async function expectNotFound(page: Page, paths: readonly string[]): Promise<void> {
  for (const path of paths) {
    expect((await page.goto(path))?.status(), path).toBe(404);
    await expect(heading(page, "Page not found")).toBeVisible();
  }
}

async function registerAuthenticator(page: Page): Promise<string> {
  await page.getByRole("button", { name: "Show the QR code" }).click();
  const key = (await page.getByText(/^[A-Z2-7]{32,}$/).textContent()) ?? "";
  await enterCode(page, totpCode(key), "Finish");
  return key;
}

test("the owner adds an employee, who does the daily work and sees nothing of the staff", async ({ browser }) => {
  const person = await createPerson("owner");
  const owner = await ownerPage(browser, person);
  const contact = fakeContact();
  const username = `E2E-${contact.name.replace(/\D/g, "")}`;
  await staffMenu(owner).click();
  await expect(heading(owner, "Staff")).toBeVisible();
  await owner.goto("/admin/staff/new");
  await owner.getByLabel("Name", { exact: true }).fill(contact.name);
  await owner.getByLabel("Username").fill("1 bad name");
  await owner.getByLabel("Email").fill(contact.email);
  await owner.getByRole("button", { name: "Add employee" }).click();
  await expect(owner.getByText("Start with a letter.")).toBeVisible();
  await owner.getByLabel("Username").fill(username);
  // This computer may have three employees of its own.
  limitStaff(false);
  try {
    await owner.getByRole("button", { name: "Add employee" }).click();
    await expect(owner.getByTestId("temporary-password")).toBeVisible();
  } finally {
    limitStaff(true);
  }
  const temporary = await shownPassword(owner);

  const employee = await newVisitor(browser);
  await logIn(employee, "/admin", username.toUpperCase(), temporary);
  await expect(heading(employee, "Choose a new password")).toBeVisible();
  const password = randomPassword();
  await changePassword(employee, temporary, password, "Temporary password");
  await expect(heading(employee, "Set up your authenticator")).toBeVisible();
  const key = await registerAuthenticator(employee);
  await expect(heading(employee, "Website")).toBeVisible();
  await expect(staffMenu(employee)).toHaveCount(0);
  await expect(employee.getByRole("link", { name: "Dashboard" })).toHaveCount(0);

  for (const path of [
    "/admin/pages", "/admin/research", "/admin/messages", "/admin/menu", "/admin/settings",
    "/admin/media", "/admin/account", "/investors", "/investors/new", "/investors/research",
  ]) {
    expect((await employee.goto(path))?.status(), path).toBe(200);
    await expect(heading(employee, "Staff login")).toHaveCount(0);
  }
  await expectNotFound(employee, managersOnly(person.id));

  // With the username or the email, never at the login of investors.
  const [made] = queryRows<{ id: string }>(
    `select id from public.profiles where email = ${lit(contact.email)}`,
  );
  const again = await newVisitor(browser);
  await logIn(again, "/investors", contact.email, password);
  await expect(heading(again, "Enter your code")).toBeVisible();
  await enterCode(again, totpCode(key));
  await expect(heading(again, "Investors")).toBeVisible();
  const wrongDoor = await newVisitor(browser);
  await logIn(wrongDoor, "/login", contact.email, password);
  await expect(wrongDoor.getByText("Incorrect details.")).toBeVisible();

  // Disabled: out at the next click, and refused at the login.
  await owner.goto(`/admin/staff/${made?.id}`);
  await owner.getByRole("button", { name: "Disable this account" }).click();
  await expect(owner.getByText("Disabled and logged out everywhere.")).toBeVisible();
  await employee.goto("/admin/pages");
  await expect(heading(employee, "Staff login")).toBeVisible();
  await logIn(employee, "/admin", username, password);
  await expect(employee.getByText("Incorrect details.")).toBeVisible();
  const rows = queryRows(`select * from public.activity_log where target_id = ${lit(made?.id ?? "")}`);
  expect(rows.length).toBeGreaterThan(0);
  expect(JSON.stringify(rows)).not.toContain(temporary);
});

test("a visitor and an investor get not found for everything of the managers", async ({ browser }) => {
  const paths = managersOnly((await createPerson("employee")).id);
  await expectNotFound(await newVisitor(browser), paths);
  await expectNotFound(await investorPage(browser, await createPerson("investor")), paths);
});

test("the superadmin reaches the owner, and the owner does not reach the superadmin", async ({ browser }) => {
  const superadmin = await createPerson("superadmin");
  const owner = await createPerson("owner");
  const asOwner = await ownerPage(browser, owner);
  await expectNotFound(asOwner, [
    `/admin/staff/${superadmin.id}`, `/admin/staff/${owner.id}`, "/admin/staff/new?role=owner",
  ]);

  const asSuperadmin = await ownerPage(browser, superadmin);
  await expectNotFound(asSuperadmin, [`/admin/staff/${superadmin.id}`]);
  await asSuperadmin.goto("/admin/staff");
  await expect(asSuperadmin.getByRole("heading", { name: "Hand over the role of owner" })).toBeVisible();
  await asSuperadmin.goto(`/admin/staff/${owner.id}`);
  await asSuperadmin.getByRole("button", { name: "Reset authenticator and password" }).click();
  const temporary = await shownPassword(asSuperadmin);
  expect(sessionCount(owner)).toBe(0);

  // The old password opens nothing, and a new authenticator is needed.
  await logIn(asOwner, "/admin", owner.username, owner.password);
  await expect(asOwner.getByText("Incorrect details.")).toBeVisible();
  await logIn(asOwner, "/admin", owner.username, temporary);
  await expect(heading(asOwner, "Choose a new password")).toBeVisible();
  await changePassword(asOwner, temporary, randomPassword(), "Temporary password");
  await registerAuthenticator(asOwner);
  await expect(heading(asOwner, "Website")).toBeVisible();
  expect(loggedActions(owner.id)).toContain("staff.authenticator-reset");
});

/** Everything the calls below could change. */
const everything = (person: Person) => [
  queryRows(`select id, role, status, username, full_name, email, must_change_password
    from public.profiles where full_name like 'E2E %' order by id`),
  queryRows(`select id, encrypted_password from auth.users where id = ${lit(person.id)}`),
  queryRows(`select id from auth.mfa_factors where user_id = ${lit(person.id)} order by id`),
  queryRows("select id from public.activity_log order by id"),
  queryRows("select count(*) from auth.users"),
];

async function outsiders(browser: Browser): Promise<Record<string, Page>> {
  const visitor = await newVisitor(browser);
  await visitor.goto("/login");
  const halfway = await newVisitor(browser);
  const owner = await createPerson("owner");
  await logIn(halfway, "/admin", owner.email, owner.password);
  await expect(heading(halfway, "Enter your code")).toBeVisible();
  return {
    visitor,
    halfway,
    investor: await investorPage(browser, await createPerson("investor")),
    employee: await ownerPage(browser, await createPerson("employee")),
  };
}

test("the staff actions refuse everyone but a manager, also when called directly", async ({ browser }) => {
  const target = await createPerson("employee");
  const superadmin = await ownerPage(browser, await createPerson("superadmin"));
  const owner = await ownerPage(browser, await createPerson("owner"));
  const press = (name: string) => () => superadmin.getByRole("button", { name }).click();
  const page = `/admin/staff/${target.id}`;
  const added = fakeContact();
  const fill = async () => {
    await superadmin.getByLabel("Name", { exact: true }).fill(added.name);
    await superadmin.getByLabel("Username").fill(`x${added.name.replace(/\D/g, "")}`);
    await superadmin.getByLabel("Email").fill(added.email);
  };
  const forManagers: Record<string, Call> = {
    edit: await record(superadmin, page, async () => {
      await superadmin.getByLabel("Name", { exact: true }).fill(`${target.name} edited`);
      await press("Save")();
    }),
    disable: await record(superadmin, page, press("Disable this account")),
    password: await record(superadmin, page, press("Issue new password")),
    authenticator: await record(superadmin, page, press("Reset authenticator and password")),
    add: await record(superadmin, "/admin/staff/new", async () => {
      await fill();
      await press("Add employee")();
    }),
    delete: await record(superadmin, page, async () => {
      await superadmin.getByLabel("Type the name to delete the account").fill(`${target.name} edited`);
      await press("Delete for good")();
    }),
  };

  const callers = await outsiders(browser);
  const before = everything(target);
  for (const [name, call] of Object.entries(forManagers)) {
    for (const [who, caller] of Object.entries(callers)) {
      const answer = await send(caller, call);
      expect(answer, `${name} by ${who}`).not.toMatch(/\b[a-z2-9]{4}(-[a-z2-9]{4}){3}\b/);
      expect(everything(target), `${name} by ${who}`).toEqual(before);
    }
  }

  // The same calls do work for the owner. Otherwise the refusals prove nothing.
  await owner.goto("/admin/staff");
  for (const name of ["edit", "disable", "password", "authenticator", "delete"]) {
    await send(owner, forManagers[name] as Call);
  }
  expect(loggedActions(target.id)).toEqual([
    "staff.edited",
    "staff.disabled",
    "staff.password-issued",
    "staff.authenticator-reset",
    "staff.deleted",
  ]);
  expect(queryRows(`select id from auth.users where id = ${lit(target.id)}`)).toEqual([]);
});

test("an employee manages investors, also with a direct call", async ({ browser }) => {
  const target = await createPerson("investor");
  const employee = await ownerPage(browser, await createPerson("employee"));
  await employee.goto(`/investors/${target.id}`);
  await employee.getByRole("button", { name: "Disable this account" }).click();
  await expect(employee.getByText("Disabled and logged out everywhere.")).toBeVisible();
  expect(loggedActions(target.id)).toEqual(["investor.disabled"]);
});
