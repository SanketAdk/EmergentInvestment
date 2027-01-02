import { randomUUID } from "node:crypto";
import { PDFDocument } from "@cantoo/pdf-lib";
import { type Browser, expect, type Page, test } from "@playwright/test";
import { adminClient, lit, queryRows, runSql } from "../../scripts/local-supabase.mts";
import { samplePdf } from "../../scripts/sample-pdf.mts";
import { totpCode } from "../../tests/access/totp.mts";
import { createPerson, investorPage, newVisitor, type Person, removePeople } from "../accounts/people.mts";
import { button, newOwner } from "../cms/pages.mts";
import {
  addItem,
  address,
  askPassword,
  download,
  pdf,
  pdfPassword,
  readPdf,
  removeResearch,
  status,
  upload,
} from "./items.mts";

/* Personal, locked copies of exclusive PDFs, and the password that opens them. */

const clean = async () => {
  await removeResearch();
  await removePeople();
};
test.beforeAll(clean);
test.afterAll(clean);

const newPdf = "/investors/research/new";
const shown = (page: Page) => page.getByTestId("pdf-password");

/** A published exclusive PDF that all of these people may read. */
async function published(page: Page, people: Person[], words = "E2E secret words") {
  const title = `E2E copies ${randomUUID().slice(0, 8)}`;
  const slug = address("copies");
  const id = await addItem(page, title, slug, newPdf);
  await page.getByLabel("Summary", { exact: true }).fill("E2E summary");
  await page.getByLabel("Date", { exact: true }).fill("2020-01-31");
  await upload(page, words);
  await button(page, "Publish").click();
  await expect(page.getByText(/^Published, but nobody/)).toBeVisible();
  for (const person of people) await page.getByLabel(person.email).check();
  await button(page, "Save who can read this").click();
  await expect(page.getByText(/^Saved\. \d investor/)).toBeVisible();
  return { id, title, path: `/portal/research/${slug}`, file: `/files/${id}` };
}

const copiesOf = (id: string) =>
  queryRows<{ number: string; investor_id: string; status: string }>(
    `select number, investor_id, status from private.pdf_copies where publication_id = ${lit(id)} order by started_at`,
  );
/** As if the code was passed this many minutes ago. */
const codePassed = (person: Person, minutes: number) =>
  runSql(`
    update auth.mfa_amr_claims set updated_at = now() - interval '${minutes} minutes'
    where authentication_method = 'totp'
      and session_id in (select id from auth.sessions where user_id = ${lit(person.id)});
  `);
const people = (browser: Browser) =>
  Promise.all([createPerson("investor"), createPerson("investor")]).then(async ([one, two]) => ({
    one,
    two,
    first: await investorPage(browser, one),
    second: await investorPage(browser, two),
  }));

test("two investors at the same moment each get a copy of their own, and staff find whose it is", async ({
  browser,
}) => {
  const { page } = await newOwner(browser);
  const { one, two, first, second } = await people(browser);
  const item = await published(page, [one, two]);

  await first.goto(item.path);
  await second.goto("/portal");
  await expect(second.getByText("This PDF needs a password. Ask us for it.").first()).toBeVisible();
  const [mine, theirs] = await Promise.all([
    download(first, first.getByRole("link", { name: /^Download PDF/ })),
    download(second, second.getByRole("link", { name: new RegExp(`PDF.*${item.title}`) }).first()),
  ]);
  const password = await pdfPassword(page, item.id);
  expect(password).toMatch(/^[a-hj-km-np-z2-9]{4}(-[a-hj-km-np-z2-9]{4}){3}$/);
  for (const copy of [mine, theirs]) {
    expect(copy.name).toBe(`${item.title}.pdf`);
    expect(copy.text).not.toContain("E2E secret words");
    for (const wrong of [undefined, password.replaceAll("-", ""), password.toUpperCase()]) {
      expect(readPdf(copy.bytes, wrong)).toMatchObject({ opens: false, text: "" });
    }
    const opened = readPdf(copy.bytes, password);
    expect(opened.text).toContain("E2E secret words");
    expect(opened.info).toMatch(/yes \(print:yes copy:no change:no addNotes:no algorithm:AES-256\)/);
  }
  expect(mine.bytes.equals(theirs.bytes)).toBe(false);

  const made = copiesOf(item.id);
  expect(made.map((copy) => copy.status)).toEqual(["ready", "ready"]);
  expect(made.map((copy) => copy.investor_id).sort()).toEqual([one.id, two.id].sort());
  const copy = made.find(({ investor_id }) => investor_id === one.id);
  await page.goto("/investors");
  await page.getByRole("link", { name: "Look up a copy" }).click();
  await page.getByLabel("Number on the copy").fill(` no. ${copy?.number.toLowerCase().replace("-", " ")}`);
  await button(page, "Look up").click();
  await expect(page.getByRole("link", { name: one.name })).toBeVisible();
  await expect(page.getByText(item.title)).toBeVisible();
  await expect(page.getByText("Made and sent")).toBeVisible();
  await expect(page.getByText(two.name)).toHaveCount(0);
  await page.getByLabel("Number on the copy").fill("ZZZZ-9999");
  await button(page, "Look up").click();
  await expect(page.getByText("No copy has this number.")).toBeVisible();
});

test("the password is shown, copied and changed after a fresh code only, and each time recorded", async ({
  browser,
}) => {
  const { page, person: owner } = await newOwner(browser);
  const { one, first } = await people(browser);
  const item = await published(page, [one]);
  const before = await (await first.request.get(item.file)).body();

  await button(page, "Show password").click();
  await expect(shown(page)).toBeVisible();
  await expect(page.getByText("The dashes are part of the password.")).toBeVisible();
  const old = (await shown(page).textContent()) ?? "";
  expect(readPdf(before, old).opens).toBe(true);
  await button(page, "Hide password").click();
  await expect(shown(page)).toHaveCount(0);
  await page.reload();
  await expect(button(page, "Show password")).toBeEnabled();
  expect(await page.content()).not.toContain(old);

  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await button(page, "Copy password").click();
  await expect(page.getByText("Copied, with its dashes.")).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(old);
  await page.evaluate(() => navigator.clipboard.writeText(""));

  // Eleven minutes later, every button asks for a code, and so does a request by hand.
  codePassed(owner, 11);
  for (const ask of ["show", "copy", "change"]) {
    expect(await askPassword(page, { do: ask, item: item.id })).toEqual({ status: 422, result: "needs-code" });
  }
  await button(page, "Show password").click();
  const code = page.getByLabel("Code from your authenticator app");
  await expect(code).toBeFocused();
  await expect(shown(page)).toHaveCount(0);
  await code.fill("000000");
  await button(page, "Continue").click();
  await expect(page.locator("#pdf-code-message")).toBeVisible();
  await expect(shown(page)).toHaveCount(0);
  await code.fill(totpCode(owner.keys[0] ?? ""));
  await code.press("Enter");
  await expect(shown(page)).toHaveText(old);

  page.once("dialog", (dialog) => {
    expect(dialog.message()).toContain("still open with the old password");
    void dialog.accept();
  });
  await button(page, "New password").click();
  await expect(page.getByText(/^New downloads use a new password now\./)).toBeVisible();
  await expect(shown(page)).toHaveCount(0);
  const fresh = await pdfPassword(page, item.id);
  const after = await (await first.request.get(item.file)).body();
  expect([readPdf(before, old).opens, readPdf(before, fresh).opens]).toEqual([true, false]);
  expect([readPdf(after, old).opens, readPdf(after, fresh).opens]).toEqual([false, true]);

  // The record says what happened, and never the password. The database has it only locked away.
  const log = queryRows<{ action: string; whole: string }>(
    `select action, l::text as whole from public.activity_log l where target_id = ${lit(item.id)} order by id`,
  );
  const about = log.filter(({ action }) => action.startsWith("research.pdf-password"));
  expect(about.map(({ action }) => action.replace("research.pdf-password-", ""))).toEqual([
    "made", "shown", "copied", "shown", "changed", "shown",
  ]);
  const stored = queryRows<{ sealed: string }>(
    `select sealed from private.pdf_passwords where publication_id = ${lit(item.id)}`,
  );
  for (const password of [old, fresh]) expect(JSON.stringify([log, stored])).not.toContain(password);
  await page.goto("/admin/dashboard/activity?about=research");
  await expect(page.getByRole("cell", { name: "Password of a PDF changed" }).first()).toBeVisible();
});

test("nobody else gets a password or a copy, also by hand", async ({ browser }) => {
  const { page } = await newOwner(browser);
  const { one, first, second } = await people(browser);
  const item = await published(page, [one]);
  const visitor = await newVisitor(browser);
  await visitor.goto("/");
  for (const who of [visitor, first, second]) {
    for (const ask of ["show", "copy", "change", "create"]) {
      const body = { do: ask, item: item.id, file: randomUUID() };
      expect(await askPassword(who, body)).toMatchObject({ status: 401, result: "signed-out" });
    }
    await who.goto("/investors/copies?number=ABCD-2345");
    await expect(who.getByLabel("Number on the copy")).toHaveCount(0);
  }
  const foreign = await page.request.post("/investors/research/password", {
    headers: { origin: "https://evil.example.com" },
    data: { do: "show", item: item.id },
  });
  expect(foreign.status()).toBe(403);
  for (const body of [{ do: "show" }, { do: "show", item: "x" }, { do: "read", item: item.id }]) {
    expect((await askPassword(page, body)).status).toBe(400);
  }

  expect(await status(second, item.file)).toBe(404);
  expect(await status(visitor, item.file)).toBe(404);
  // Asking whether it is there makes no copy.
  expect((await first.request.head(item.file)).status()).toBe(200);
  expect(copiesOf(item.id)).toEqual([]);
});

test("without a copy there is no file, and the page says why", async ({ browser }) => {
  const { page } = await newOwner(browser);
  const { one, first } = await people(browser);
  const item = await published(page, [one]);
  await first.setViewportSize({ width: 375, height: 812 });
  const expectProblem = async (text: RegExp) => {
    const answer = await first.request.get(item.file, { maxRedirects: 0 });
    expect(answer.status()).toBe(303);
    expect((await answer.body()).length).toBe(0);
    await first.goto(item.path);
    await first.getByRole("link", { name: /^Download PDF/ }).click();
    await expect(first.getByText("The PDF was not downloaded.")).toBeVisible();
    await expect(first.getByText(text)).toBeVisible();
  };

  // No password, as for a PDF from before there were any.
  const sealed = queryRows<{ sealed: string }>(
    `select sealed from private.pdf_passwords where publication_id = ${lit(item.id)}`,
  )[0]?.sealed;
  runSql(`delete from private.pdf_passwords where publication_id = ${lit(item.id)};`);
  await expectProblem(/not ready to download yet/);
  expect(copiesOf(item.id)).toEqual([]);

  // A password that the key of the server does not open.
  const damaged = `v1.${"A".repeat(16)}${sealed?.slice(19)}`;
  runSql(`insert into private.pdf_passwords (publication_id, sealed) values (${lit(item.id)}, ${lit(damaged)});`);
  await expectProblem(/could not be made/);
  expect(copiesOf(item.id).map((copy) => copy.status)).toEqual(["failed", "failed"]);

  // A file that is gone.
  runSql(`update private.pdf_passwords set sealed = ${lit(sealed ?? "")} where publication_id = ${lit(item.id)};`);
  const path = queryRows<{ path: string }>(
    `select path from public.pdf_files where publication_id = ${lit(item.id)}`,
  )[0]?.path;
  await adminClient().storage.from("private-pdfs").remove([path ?? ""]);
  await expectProblem(/could not be made/);

  // Too many.
  runSql(`
    insert into private.pdf_copies (number, publication_id, title, investor_id, investor_name, file_path, status)
    select 'ZZZZ-EEE' || n, ${lit(item.id)}, 'E2E', ${lit(one.id)}, ${lit(one.name)}, 'E2E', 'ready'
    from generate_series(2, 9) n;
  `);
  await expectProblem(/many copies/);
  const wide = await first.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect(wide).toBeLessThanOrEqual(0);
});

test("a PDF of which no copy can be made is refused at the upload, and a signed one comes with a warning", async ({
  browser,
}) => {
  const { page } = await newOwner(browser);
  const id = await addItem(page, "E2E refused", address("refused"), newPdf);
  const doc = await PDFDocument.load(samplePdf());
  doc.encrypt({ userPassword: "E2E", ownerPassword: "E2E" });
  const locked = Buffer.from(await doc.save({ useObjectStreams: false }));
  const whole = samplePdf("E2E");
  const choose = async (buffer: Buffer) => {
    await page.getByLabel(/PDF file$/).setInputFiles({ ...pdf(""), buffer });
    await button(page, "Upload PDF").click();
  };
  await choose(locked);
  await expect(page.getByText(/This PDF is locked\. Remove its password first/)).toBeVisible();
  await choose(whole.subarray(0, whole.length - 60));
  await expect(page.getByText(/This PDF is damaged or not complete\./)).toBeVisible();
  await expect(page.getByText("Up to 20 MB.", { exact: false })).toBeVisible();
  expect(queryRows(`select 1 from public.pdf_files where publication_id = ${lit(id)}`)).toEqual([]);

  await choose(samplePdf("E2E /ByteRange"));
  await expect(page.getByText(/^This PDF is signed\./)).toBeVisible();
  await expect(button(page, "Show password")).toBeVisible();
});

test("a public PDF is the same file as before, byte for byte", async ({ browser }) => {
  const { page } = await newOwner(browser);
  const title = "E2E public copy";
  const slug = address("public-copy");
  const id = await addItem(page, title, slug);
  await page.getByLabel("Summary", { exact: true }).fill("E2E summary");
  await page.getByLabel("Date", { exact: true }).fill("2020-01-31");
  await upload(page, "E2E open words");
  await expect(page.getByText("Password of the PDF")).toHaveCount(0);
  await button(page, "Publish").click();
  await expect(page.getByText("Published. Visitors can see it now.")).toBeVisible();
  const { first } = await people(browser);
  for (const who of [await newVisitor(browser), first]) {
    expect((await (await who.request.get(`/files/${id}`)).body()).equals(samplePdf("E2E open words"))).toBe(true);
  }
  await first.goto(`/portal/research/${slug}`);
  await expect(first.getByText("This PDF needs a password.", { exact: false })).toHaveCount(0);
  expect(copiesOf(id)).toEqual([]);
});
