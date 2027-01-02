import { randomUUID } from "node:crypto";
import { expect, type Page, test } from "@playwright/test";
import { lit, queryRows } from "../../scripts/local-supabase.mts";
import { newVisitor, removePeople } from "../accounts/people.mts";
import { button, newOwner } from "../cms/pages.mts";
import { record } from "../made.mts";
import { removeMessages } from "./settings.mts";

const clear = async () => {
  removeMessages();
  await removePeople();
};
test.beforeAll(clear);
test.afterAll(clear);

const newSubject = () => record("messages", `E2E subject ${randomUUID().slice(0, 8)}`);
const stored = (subject: string) =>
  queryRows<{ name: string; email: string; body: string }>(
    `select name, email, body from public.messages where subject = ${lit(subject)}`,
  );
const thanks = (page: Page) => page.getByText("Thank you. Your message has arrived.");

async function fill(page: Page, subject: string, message = "E2E message") {
  const form = page.getByRole("form", { name: "Send us a message" });
  await form.getByLabel("Name").fill("E2E Visitor");
  await form.getByLabel("Email").fill("visitor@example.com");
  await form.getByLabel("Subject").fill(subject);
  await form.getByLabel("Message", { exact: true }).fill(message);
}
const post = (page: Page, data: object, headers: Record<string, string> = {}) =>
  page.request.post("/contact/request", { data, headers });

test("the menu leads to the form, and a message reaches the owner, who deletes it", async ({ browser }) => {
  const visitor = await newVisitor(browser);
  const subject = newSubject();
  await visitor.goto("/login");
  await visitor.getByRole("navigation", { name: "Main" }).locator('a[href="/#contact"]').click();
  await expect(visitor).toHaveURL("/#contact");
  await expect(visitor.getByRole("heading", { name: "Get in touch" })).toBeInViewport();
  // The same details are not shown twice, one below the other.
  await expect(visitor.locator(".footer-contact")).toBeHidden();

  await button(visitor, "Send message").click();
  await expect(visitor.getByLabel("Name")).toBeFocused();
  await expect(visitor.getByText("Enter a full email address, such as name@example.com.")).toBeVisible();

  await fill(visitor, subject, "E2E first line\n<b>E2E</b> https://example.com");
  await button(visitor, "Send message").click();
  await expect(thanks(visitor)).toBeVisible();
  await expect(visitor.getByLabel("Name")).toHaveValue("");
  expect(stored(subject)).toEqual([
    {
      name: "E2E Visitor",
      email: "visitor@example.com",
      body: "E2E first line\n<b>E2E</b> https://example.com",
    },
  ]);

  const { page } = await newOwner(browser);
  await page.goto("/admin/messages");
  const message = page.getByRole("listitem").filter({ hasText: subject });
  // As plain words, and not as a link.
  await expect(message).toContainText("<b>E2E</b> https://example.com");
  await expect(message.getByRole("link")).toHaveCount(1);
  page.once("dialog", (dialog) => void dialog.accept());
  await message.getByRole("button", { name: /^Delete the message/ }).click();
  await expect(message).toHaveCount(0);
  expect(stored(subject)).toEqual([]);
});

test("what was typed stays when it fails, and after five messages there is a pause", async ({ browser }) => {
  const visitor = await newVisitor(browser);
  const subject = newSubject();
  await visitor.goto("/");
  await fill(visitor, subject);
  await visitor.route("**/contact/request", (route) => route.abort());
  await button(visitor, "Send message").click();
  await expect(visitor.getByText(/^Your message was not sent\./)).toBeVisible();
  await expect(visitor.getByLabel("Subject")).toHaveValue(subject);
  await visitor.unroute("**/contact/request");

  const headers = { origin: "http://localhost:3000" };
  const data = { name: "E2E", email: "a@example.com", subject, message: "E2E" };
  for (let count = 0; count < 5; count++) expect((await post(visitor, data, headers)).status()).toBe(200);
  await button(visitor, "Send message").click();
  await expect(visitor.getByText(/^Too many messages were sent\./)).toBeVisible();
  await expect(visitor.getByLabel("Subject")).toHaveValue(subject);
  expect(stored(subject)).toHaveLength(5);
});

test("a double click sends one message, and Nepali and emoji arrive as typed", async ({ browser }) => {
  const visitor = await newVisitor(browser);
  const subject = newSubject();
  const words = "नमस्ते, यो परीक्षण हो 👩🏽‍💻 é";
  await visitor.goto("/");
  await fill(visitor, subject, words);
  await button(visitor, "Send message").dblclick();
  await expect(thanks(visitor)).toBeVisible();
  expect(stored(subject).map(({ body }) => body)).toEqual([words]);
});

test("other sites, spam programs and wrong data save nothing", async ({ browser }) => {
  const visitor = await newVisitor(browser);
  const subject = newSubject();
  const data = { name: "E2E", email: "a@example.com", subject, message: "E2E" };
  const headers = { origin: "http://localhost:3000" };
  expect((await post(visitor, data)).status()).toBe(403);
  expect((await post(visitor, data, { origin: "https://evil.example.com" })).status()).toBe(403);
  expect((await post(visitor, { ...data, email: "x" }, headers)).status()).toBe(422);
  expect((await post(visitor, { ...data, message: "x".repeat(70_000) }, headers)).status()).toBe(400);
  // The hidden field: it gets the same answer as a person does.
  const trapped = await post(visitor, { ...data, fax_number: "1" }, headers);
  expect(await trapped.json()).toEqual({ result: "sent" });
  expect(stored(subject)).toEqual([]);
});

test("the form can be used on a phone, and loads nothing from other sites", async ({ browser }) => {
  const visitor = await newVisitor(browser);
  const others: string[] = [];
  visitor.on("request", (request) => {
    if (new URL(request.url()).hostname !== "localhost") others.push(request.url());
  });
  await visitor.setViewportSize({ width: 375, height: 812 });
  await visitor.goto("/#contact");
  const box = await visitor.getByLabel("Message", { exact: true }).boundingBox();
  expect((box?.x ?? 0) + (box?.width ?? 999)).toBeLessThanOrEqual(375);
  await expect(visitor.getByRole("main").getByRole("link", { name: "Open in Google Maps (new tab)" })).toHaveAttribute(
    "href",
    /^https:\/\//,
  );
  expect(others).toEqual([]);
});
