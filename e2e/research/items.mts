import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, type Page } from "@playwright/test";
import { adminClient, queryRows, runSql } from "../../scripts/local-supabase.mts";
import { samplePdf } from "../../scripts/sample-pdf.mts";
import { heading } from "../accounts/people.mts";
import { button } from "../cms/pages.mts";
import { change, made, record, sqlList } from "../made.mts";

/* What the browser tests of research share. */

/** Deletes the items at addresses that these tests made up, with their PDFs, and no others. */
export async function removeResearch(): Promise<void> {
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

export const address = (name: string) =>
  record("research", `e2e-${name}-${randomUUID().slice(0, 8)}`);
export const pdf = (words: string) => ({
  name: "scan0001.pdf",
  mimeType: "application/pdf",
  buffer: samplePdf(words),
});
export const uploads = "**/storage/v1/object/upload/sign/private-pdfs/**";

export async function addItem(
  page: Page,
  title: string,
  slug: string,
  add = "/admin/research/new",
): Promise<string> {
  await page.goto(add);
  await page.getByLabel("Title").fill(title);
  await page.getByLabel("Address").fill(slug);
  await button(page, "Continue").click();
  await expect(heading(page, `Edit: ${title}`)).toBeVisible();
  await expect(button(page, "Save draft")).toBeEnabled();
  return new URL(page.url()).pathname.split("/").at(-1) ?? "";
}

export async function upload(page: Page, words: string): Promise<void> {
  await page.getByLabel(/PDF file$/).setInputFiles(pdf(words));
  await button(page, "Upload PDF").click();
  await expect(button(page, "Replace the PDF")).toBeVisible();
}

export const status = async (who: Page, path: string) =>
  (await who.request.get(path, { maxRedirects: 0 })).status();

/** What the password box of the editor asks the server, by hand. */
export const askPassword = (who: Page, body: object) =>
  who.evaluate(async (text) => {
    const response = await fetch("/investors/research/password", { method: "POST", body: text });
    const reply = (await response.json().catch(() => ({}))) as { result?: string; password?: string };
    return { status: response.status, ...reply };
  }, JSON.stringify(body));

/** As staff who passed the code in the last ten minutes. */
export async function pdfPassword(staff: Page, item: string): Promise<string> {
  const { password } = await askPassword(staff, { do: "show", item });
  if (!password) throw new Error("There is no password");
  return password;
}

/** What Poppler, another PDF program, finds in a file. `text` is empty when it does not open. */
export function readPdf(bytes: Buffer, password?: string): { opens: boolean; text: string; info: string } {
  const secret = password ? ["-upw", password] : [];
  const run = (program: string, ...more: string[]) =>
    spawnSync(program, [...secret, "-", ...more], { input: bytes, encoding: "utf8" });
  const info = run("pdfinfo");
  return { opens: info.status === 0, text: run("pdftotext", "-").stdout, info: info.stdout };
}

/** Clicks a link to a PDF, and answers the name and the content that arrive. */
export async function download(page: Page, link: ReturnType<Page["getByRole"]>) {
  const arriving = page.waitForEvent("download");
  await link.click();
  const file = await arriving;
  const bytes = readFileSync(await file.path());
  return { name: file.suggestedFilename(), text: bytes.toString("latin1"), bytes };
}
