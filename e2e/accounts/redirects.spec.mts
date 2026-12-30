import { expect, test } from "@playwright/test";
import { totpCode } from "../../tests/access/totp.mts";
import { createPerson, enterCode, heading, logIn, newVisitor, removePeople } from "./people.mts";

test.beforeAll(removePeople);
test.afterAll(removePeople);

test("a changed login, code or logout form leads to no other site", async ({ browser }) => {
  const owner = await createPerson("owner");
  const page = await newVisitor(browser);
  const outside: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).hostname !== "localhost") outside.push(request.url());
  });
  const change = (name: string, to: string) =>
    page.locator(`input[name="${name}"]`).first().evaluate((field, value) => {
      (field as HTMLInputElement).value = value;
    }, to);

  await page.goto("/investors");
  await change("area", "https://evil.example.com/");
  await page.getByLabel(/^(Email|Username)/).fill(owner.email);
  await page.getByLabel("Password", { exact: true }).fill(owner.password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(heading(page, "Enter your code")).toBeVisible();

  await change("area", "//evil.example.com");
  await enterCode(page, totpCode(owner.keys[0] ?? ""));
  await expect(heading(page, "Website")).toBeVisible();

  await change("to", "https://evil.example.com/");
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL("/login");

  // An address that asks to be sent on is not followed either.
  await logIn(page, "/admin?area=https://evil.example.com/&next=//evil.example.com", owner.email, owner.password);
  await expect(heading(page, "Enter your code")).toBeVisible();
  expect(new URL(page.url()).hostname).toBe("localhost");
  expect(outside).toEqual([]);
});
