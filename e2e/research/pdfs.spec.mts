import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { adminClient, lit, queryRows, runSql } from "../../scripts/local-supabase.mts";
import { samplePdf } from "../../scripts/sample-pdf.mts";
import {
  createPerson,
  heading,
  investorPage,
  loggedActions,
  newVisitor,
  removePeople,
} from "../accounts/people.mts";
import { button, newOwner } from "../cms/pages.mts";
import { change, made, record, sqlList } from "../made.mts";

/** Deletes the items at addresses that these tests made up, with their PDFs, and no others. */
async function removeResearch(): Promise<void> {
  const mine = `select id from public.publications where slug in (${sqlList(made().research)})`;
  const paths = queryRows<{ path: string }>(
    `select path from public.pdf_files where publication_id in (${mine})`,
  ).map(({ path }) => path);
  if (paths.length > 0) await adminClient().storage.from("private-pdfs").remove(paths);
  runSql(`
    delete from public.pdf_files where publication_id in (${mine});
    delete from public.publications where slug in (${sqlList(made().research)});
  `);
  change({ research: [] });
}

test.beforeAll(async () => {
  await removeResearch();
  removePeople();
});
test.afterAll(async () => {
  await removeResearch();
  removePeople();
});

const address = (name: string) =>
  record("research", `e2e-${name}-${randomUUID().slice(0, 8)}`);
const pdf = (words: string) => ({
  name: "scan0001.pdf",
  mimeType: "application/pdf",
  buffer: samplePdf(words),
});
const uploads = "**/storage/v1/object/upload/sign/private-pdfs/**";

async function addItem(page: Page, title: string, slug: string): Promise<string> {
  await page.goto("/admin/research/new");
  await page.getByLabel("Title").fill(title);
  await page.getByLabel("Address").fill(slug);
  await button(page, "Continue").click();
  await expect(heading(page, `Edit: ${title}`)).toBeVisible();
  await expect(button(page, "Save draft")).toBeEnabled();
  return new URL(page.url()).pathname.split("/").at(-1) ?? "";
}

async function upload(page: Page, words: string): Promise<void> {
  await page.getByLabel(/PDF file$/).setInputFiles(pdf(words));
  await button(page, "Upload PDF").click();
  await expect(button(page, "Replace the PDF")).toBeVisible();
}

const status = async (who: Page, path: string) =>
  (await who.request.get(path, { maxRedirects: 0 })).status();

/** Clicks a link to a PDF, and answers the name and the content that arrive. */
async function download(page: Page, link: ReturnType<Page["getByRole"]>) {
  const arriving = page.waitForEvent("download");
  await link.click();
  const file = await arriving;
  return { name: file.suggestedFilename(), text: readFileSync(await file.path(), "latin1") };
}

test("a PDF goes from draft to the site, is replaced, and is taken off", async ({ browser }) => {
  const { page } = await newOwner(browser);
  const visitor = await newVisitor(browser);
  const title = `E2E बैंक: Banks ${randomUUID().slice(0, 8)}`;
  const slug = address("pdf");
  const path = `/documents/${slug}`;
  const id = await addItem(page, title, slug);

  // An unfinished item can be saved, and says what is missing before it is published.
  await button(page, "Publish").click();
  await expect(page.getByText("Upload a PDF.")).toBeVisible();
  await page.getByLabel("Summary", { exact: true }).fill("E2E summary");
  await page.getByLabel("Date", { exact: true }).fill("2020-01-31");
  await page.getByLabel("Tags").fill("e2e, banks");
  await upload(page, "E2E first");
  await button(page, "Save draft").click();
  await expect(page.getByText("Draft saved.")).toBeVisible();
  expect(await status(visitor, path)).toBe(404);
  expect(await status(visitor, `/files/${id}`)).toBe(404);

  await button(page, "Preview").click();
  const frame = page.frameLocator("iframe");
  await expect(frame.getByRole("heading", { level: 1, name: title })).toBeVisible();
  await page.getByRole("link", { name: "Back to editing" }).click();
  await expect(button(page, "Publish")).toBeEnabled();
  await button(page, "Publish").click();
  await expect(page.getByText("Published. Visitors can see it now.")).toBeVisible();

  await visitor.goto("/documents");
  await visitor.getByRole("link", { name: title, exact: true }).click();
  await expect(visitor).toHaveURL(path);
  await expect(heading(visitor, title)).toBeVisible();
  await expect(visitor.getByText("31 January 2020")).toBeVisible();
  const link = visitor.getByRole("link", { name: /^Download the PDF/ });
  const first = await download(visitor, link);
  // From the title, without the colon that some systems refuse.
  expect(first.name).toBe(`${title.replace(":", "")}.pdf`);
  expect(first.text).toContain("E2E first");

  // The answer that sends the browser on is never stored. The link lasts 60 seconds.
  const answer = await visitor.request.get(`/files/${id}`, { maxRedirects: 0 });
  expect(answer.status()).toBe(302);
  expect(answer.headers()["cache-control"]).toBe("private, no-store");
  const token = new URL(answer.headers().location ?? "").searchParams.get("token") ?? "";
  const { iat, exp } = JSON.parse(
    Buffer.from(token.split(".")[1] ?? "", "base64url").toString(),
  ) as { iat: number; exp: number };
  expect(exp - iat).toBe(60);

  // A replaced PDF is seen only after publishing.
  await button(page, "Replace the PDF").click();
  await upload(page, "E2E second");
  await button(page, "Save draft").click();
  await expect(page.getByText("Draft saved.")).toBeVisible();
  expect((await download(visitor, link)).text).toContain("E2E first");
  await button(page, "Publish").click();
  await expect(page.getByText("Published. Visitors can see it now.")).toBeVisible();
  expect((await download(visitor, link)).text).toContain("E2E second");

  // A later date hides everything at once.
  await page.getByLabel("Date", { exact: true }).fill("2999-01-31");
  await button(page, "Publish").click();
  await expect(page.getByText(/^Published\. Visitors see it from 31 January 2999/)).toBeVisible();
  expect(await status(visitor, path)).toBe(404);
  expect(await status(visitor, `/files/${id}`)).toBe(404);
  await visitor.goto("/documents");
  await expect(visitor.getByText(title)).toHaveCount(0);

  page.on("dialog", (dialog) => dialog.accept());
  await page.getByLabel("Date", { exact: true }).fill("2020-01-31");
  await button(page, "Publish").click();
  await expect(page.getByText("Published. Visitors can see it now.")).toBeVisible();
  expect(await status(visitor, path)).toBe(200);
  await button(page, "Take off the site").click();
  await expect(page.getByText(/^Taken off the site/)).toBeVisible();
  expect(await status(visitor, path)).toBe(404);
  expect(await status(visitor, `/files/${id}`)).toBe(404);

  await page.goto(`/admin/research/${id}/settings`);
  await page.getByLabel("Type the title of the item to delete it").fill(title);
  await button(page, "Delete for good").click();
  await expect(page.getByText(`“${title}” is deleted.`)).toBeVisible();
  expect(queryRows(`select id from public.publications where id = ${lit(id)}`)).toEqual([]);
  expect(loggedActions(id)).toEqual([
    "research.added",
    ...Array(4).fill("research.published"),
    "research.unpublished",
    "research.deleted",
  ]);
});

test("an interrupted upload says so, keeps the form, and works on the next try", async ({ browser }) => {
  const { page } = await newOwner(browser);
  await addItem(page, "E2E interrupted", address("interrupted"));
  await page.getByLabel("Summary", { exact: true }).fill("E2E typed before the upload");

  await page.getByLabel("PDF file").setInputFiles({ ...pdf("x"), buffer: Buffer.from("<html>") });
  await button(page, "Upload PDF").click();
  await expect(page.getByText("This file is not a PDF. Choose another one.")).toBeVisible();

  await page.route(uploads, (route) => route.abort("connectionreset"));
  await page.getByLabel("PDF file").setInputFiles(pdf("E2E interrupted"));
  await button(page, "Upload PDF").click();
  await expect(page.getByText("The upload was interrupted. The PDF was not added.")).toBeVisible();
  await expect(page.getByLabel("Summary", { exact: true })).toHaveValue("E2E typed before the upload");

  await page.unroute(uploads);
  await button(page, "Try again").click();
  await expect(button(page, "Replace the PDF")).toBeVisible();
  await expect(page.getByText("The upload was interrupted.")).toHaveCount(0);
  await expect(page.getByLabel("Summary", { exact: true })).toHaveValue("E2E typed before the upload");

  // Only the last step is lost: the file has arrived and is not sent again.
  let sent = 0;
  await page.route(uploads, (route) => {
    if (route.request().method() === "PUT") sent += 1;
    return route.continue();
  });
  await button(page, "Replace the PDF").click();
  await page.getByLabel("New PDF file").setInputFiles(pdf("E2E again"));
  await page.route("**/admin/research/upload", (route) =>
    (route.request().postData() ?? "").includes("finish") ? route.abort() : route.continue(),
  );
  await button(page, "Upload PDF").click();
  await expect(page.getByText("The upload was interrupted. The PDF was not added.")).toBeVisible();
  await page.unroute("**/admin/research/upload");
  await button(page, "Try again").click();
  await expect(button(page, "Replace the PDF")).toBeVisible();
  expect(sent).toBe(1);
});

test("an exclusive item appears nowhere public, and not in /admin", async ({ browser }) => {
  const { page } = await newOwner(browser);
  const visitor = await newVisitor(browser);
  const investor = await investorPage(browser, await createPerson("investor"));
  const title = `E2E exclusive ${randomUUID()}`;
  const slug = address("exclusive");
  const id = await addItem(page, title, slug);
  // There is no screen for this until a later round.
  runSql(`
    update public.publications
    set visibility = 'selected', status = 'published', file_path = 'x.pdf',
        published_at = now() - interval '1 day'
    where id = ${lit(id)};
  `);
  for (const who of [visitor, investor]) {
    expect(await status(who, `/documents/${slug}`)).toBe(404);
    expect(await status(who, `/files/${id}`)).toBe(404);
    expect(await (await who.request.get("/documents")).text()).not.toContain(title);
  }
  expect(await (await page.request.get("/admin/research")).text()).not.toContain(title);
  for (const screen of ["", "/preview", "/frame", "/history", "/settings"]) {
    const body = await (await page.request.get(`/admin/research/${id}${screen}`)).text();
    expect(body, screen).not.toContain(title);
  }
  const answer = await page.evaluate(async (item) => {
    const body = JSON.stringify({ do: "unpublish", id: item });
    return (await fetch("/admin/research/request", { method: "POST", body })).status;
  }, id);
  expect(answer).toBe(500);
  expect(
    queryRows(`select status from public.publications where id = ${lit(id)}`),
  ).toEqual([{ status: "published" }]);
});
