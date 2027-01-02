import { expect, type Page, test } from "@playwright/test";
import { randomPassword } from "../../scripts/local-supabase.mts";
import { createPerson, heading, logIn, newVisitor, removePeople } from "./people.mts";

test.beforeAll(removePeople);
test.afterAll(removePeople);

const show = (page: Page) => page.getByRole("button", { name: "Show password" });
const hide = (page: Page) => page.getByRole("button", { name: "Hide password" });

/** Everything a browser could keep for later. */
const kept = (page: Page) =>
  page.evaluate(() => JSON.stringify([location.href, document.cookie, { ...localStorage }, { ...sessionStorage }]));

for (const path of ["/login", "/admin", "/investors"]) {
  test(`${path}: a click shows the password and the next one hides it`, async ({ browser }) => {
    const page = await newVisitor(browser);
    const said: string[] = [];
    page.on("console", (message) => said.push(message.text()));
    let sent = 0;
    page.on("request", (request) => (sent += request.method() === "POST" ? 1 : 0));
    await page.goto(path);
    const field = page.getByLabel("Password", { exact: true });
    await expect(field).toHaveAttribute("type", "password");
    await expect(field).toHaveAttribute("autocomplete", "current-password");

    const secret = "FAKE typed password 1";
    await field.fill(secret);
    await field.evaluate((input: HTMLInputElement) => input.setSelectionRange(3, 6));
    const place = () =>
      field.evaluate((input: HTMLInputElement) => [
        input.selectionStart,
        input.selectionEnd,
        document.activeElement === input,
      ]);
    for (const [button, type] of [[show(page), "text"], [hide(page), "password"]] as const) {
      await button.click();
      await expect(field).toHaveAttribute("type", type);
      await expect(field).toHaveValue(secret);
      expect(await place()).toEqual([3, 6, true]);
    }
    await page.keyboard.type("X");
    await expect(field).toHaveValue("FAKXyped password 1");

    expect(sent).toBe(0);
    expect(await kept(page)).not.toContain("yped");
    expect(said.join()).not.toContain("yped");
  });
}

test("it works by keyboard, and is large enough for a finger", async ({ browser }) => {
  const page = await newVisitor(browser);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/login");
  const field = page.getByLabel("Password", { exact: true });
  await show(page).waitFor();
  await field.fill("FAKE typed password 1");
  // Not with Tab: in Safari that key skips buttons, unless a setting is changed.
  await show(page).focus();
  await page.keyboard.press("Enter");
  await expect(field).toHaveAttribute("type", "text");
  await expect(hide(page)).toBeFocused();
  await page.keyboard.press("Space");
  await expect(field).toHaveAttribute("type", "password");
  const box = await show(page).boundingBox();
  expect(box?.width).toBeGreaterThanOrEqual(44);
  expect(box?.height).toBeGreaterThanOrEqual(44);
  await expect(page).toHaveURL("/login");
});

test("sending the form hides it, also with the Enter key, and sends what was typed", async ({ browser }) => {
  const person = await createPerson("investor");
  const page = await newVisitor(browser);
  await page.goto("/login");
  const field = page.getByLabel("Password", { exact: true });
  // Note the kind of field at the moment the form goes off.
  await show(page).waitFor();
  await page.evaluate(() => {
    const seen: string[] = [];
    Object.assign(window, { seen });
    document.addEventListener("submit", () =>
      seen.push((document.querySelector("[name=password]") as HTMLInputElement).type));
  });
  await page.getByLabel(/^Email/).fill(person.email);
  await field.fill("FAKE wrong password");
  await show(page).click();
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByText("Incorrect details.")).toBeVisible();
  await expect(field).toHaveAttribute("type", "password");

  await field.fill(person.password);
  await show(page).click();
  await field.press("Enter");
  await expect(page).toHaveURL("/portal");
  expect(await page.evaluate(() => (window as unknown as { seen?: string[] }).seen)).toEqual([
    "password",
    "password",
  ]);
  expect(await kept(page)).not.toContain(person.password);
});

test("each field of the change form has its own button", async ({ browser }) => {
  const person = await createPerson("investor", { mustChange: true });
  const page = await newVisitor(browser);
  await logIn(page, "/login", person.email, person.password);
  await expect(heading(page, "Choose a new password")).toBeVisible();
  const fields = ["Temporary password", "New password", "New password again"].map((label) =>
    page.getByLabel(label, { exact: true }));
  const next = randomPassword();
  for (const [at, field] of fields.entries()) await field.fill(at === 0 ? person.password : next);
  await expect(show(page)).toHaveCount(3);
  await show(page).nth(1).click();
  const types = () => Promise.all(fields.map((field) => field.getAttribute("type")));
  await expect.poll(types).toEqual(["password", "text", "password"]);
  await expect(hide(page)).toHaveCount(1);
  await expect(hide(page)).toHaveAccessibleDescription("New password");

  await page.getByRole("button", { name: "Change password" }).click();
  await expect(heading(page, "Library")).toBeVisible();
});
