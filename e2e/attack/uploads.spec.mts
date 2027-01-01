import { expect, type Page, test } from "@playwright/test";
import { lit, queryRows } from "../../scripts/local-supabase.mts";
import { samplePdf } from "../../scripts/sample-pdf.mts";
import { removePeople } from "../accounts/people.mts";
import { button, newOwner } from "../cms/pages.mts";
import { removeImages } from "../cms/stored-images.mts";
import { record } from "../made.mts";
import { addItem, address, download, removeResearch } from "../research/items.mts";

/* Files that are not what they say, that are too large, or that have odd names. */

const clean = async () => {
  await removeResearch();
  await removeImages();
  await removePeople();
};
test.beforeAll(clean);
test.afterAll(clean);

const mostBytes = 50 * 1024 * 1024;
type Reply = { result: string; address?: string; path?: string; name?: string; message?: string };
const ask = (page: Page, path: string, body: unknown): Promise<Reply> =>
  page.evaluate(
    async ([to, text]) =>
      (await (await fetch(to, { method: "POST", headers: { "content-type": "application/json" }, body: text })).json()) as Reply,
    [path, JSON.stringify(body)] as const,
  );
/** What the browser would send, without its checks. */
async function put(to: string, content: Buffer, type: string): Promise<number> {
  const body = new FormData();
  body.append("cacheControl", "3600");
  body.append("", new File([new Uint8Array(content)], "x", { type }));
  return (await fetch(to, { method: "PUT", body })).status;
}
const stored = (path: string) =>
  queryRows(`select 1 from storage.objects where name = ${lit(path)}`).length;

test("a PDF of exactly 50 MB fits, and one byte more does not", async ({ browser }) => {
  test.setTimeout(180_000);
  const { page } = await newOwner(browser);
  const item = await addItem(page, "E2E size", address("size"));
  const start = samplePdf("E2E large");
  const pdf = Buffer.concat([start, Buffer.alloc(mostBytes - start.length, "%")]);
  const begin = () => ask(page, "/admin/research/upload", { do: "start", item });
  const finish = (path: string) => ask(page, "/admin/research/upload", { do: "finish", item, path, name: "large.pdf" });

  const fits = await begin();
  expect(await put(fits.address ?? "", pdf, "application/pdf")).toBe(200);
  expect((await finish(fits.path ?? "")).result).toBe("added");

  const tooLarge = await begin();
  expect(await put(tooLarge.address ?? "", Buffer.concat([pdf, Buffer.from("%")]), "application/pdf")).toBeGreaterThanOrEqual(400);
  expect(stored(tooLarge.path ?? "")).toBe(0);
  expect((await finish(tooLarge.path ?? "")).result).toBe("failed");

  // The screen says so before anything is sent.
  let sent = 0;
  page.on("request", (request) => { if (request.method() === "PUT") sent += 1; });
  await page.evaluate(async (bytes) => {
    const input = document.querySelector<HTMLInputElement>("#pdf-file");
    const files = new DataTransfer();
    files.items.add(new File(["%PDF-1.4", new Uint8Array(bytes)], "larger.pdf", { type: "application/pdf" }));
    if (input) { input.files = files.files; input.dispatchEvent(new Event("change", { bubbles: true })); }
  }, mostBytes);
  await button(page, "Upload PDF").click();
  await expect(page.getByText("This PDF is larger than 50 MB. Make it smaller first.")).toBeVisible();
  expect(sent).toBe(0);
});

test("a file that only pretends to be a PDF or an image is refused and removed", async ({ browser }) => {
  const { page } = await newOwner(browser);
  const item = await addItem(page, "E2E fakes", address("fakes"));
  const html = Buffer.from("<html><script>alert(1)</script></html>");

  for (const [content, type] of [[html, "application/pdf"], [Buffer.from(" %PDF-1.4"), "application/pdf"], [Buffer.from("PK\u0003\u0004"), "application/pdf"]] as const) {
    const place = await ask(page, "/admin/research/upload", { do: "start", item });
    expect(await put(place.address ?? "", content, type)).toBe(200);
    const answer = await ask(page, "/admin/research/upload", { do: "finish", item, path: place.path, name: "x.pdf" });
    expect(answer).toEqual({ result: "refused", message: "This file is not a PDF. Choose another one." });
    expect(stored(place.path ?? "")).toBe(0);
  }
  // Another type is refused by the storage itself.
  const place = await ask(page, "/admin/research/upload", { do: "start", item });
  for (const type of ["text/html", "image/svg+xml", "application/octet-stream", "image/png"]) {
    expect(await put(place.address ?? "", html, type), type).toBeGreaterThanOrEqual(400);
  }
  expect(stored(place.path ?? "")).toBe(0);

  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  const huge = Buffer.from(png);
  huge.writeUInt32BE(50_000, 16);
  for (const [what, content] of Object.entries({
    "a page": html,
    "a drawing with a script": Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>'),
    "a picture of another type": Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0, 17, 8, 0, 9, 0, 9, 3]),
    "a picture with 50000 pixels in a row": huge,
    "a picture cut off in the first bytes": png.subarray(0, 14),
  })) {
    const room = await ask(page, "/admin/images/request", { do: "start", type: "image/png" });
    expect(await put(room.address ?? "", content, "image/png"), what).toBe(200);
    const answer = await ask(page, "/admin/images/request", { do: "finish", name: room.name, alt: record("images", `E2E fake ${what}`), decorative: false });
    expect(answer.result, what).toBe("failed");
    expect(stored(room.name ?? ""), what).toBe(0);
  }
});

test("the address for an upload takes one file, once, for its own name", async ({ browser }) => {
  const { page } = await newOwner(browser);
  const item = await addItem(page, "E2E address", address("upload-address"));
  const other = await addItem(page, "E2E other", address("upload-other"));
  const begin = () => ask(page, "/admin/research/upload", { do: "start", item });
  const place = await begin();
  const to = place.address ?? "";
  const pdf = samplePdf("E2E first");
  expect(await put(to, pdf, "application/pdf")).toBe(200);
  // Not again, so that a finished file is never exchanged.
  expect(await put(to, samplePdf("E2E second"), "application/pdf")).toBeGreaterThanOrEqual(400);
  // Not for another name, and not in the other places.
  const unused = (await begin()).path ?? "";
  for (const at of [to.replace(place.path ?? "", unused), to.replace("private-pdfs", "public-images"), to.replace("private-pdfs", "private-files")]) {
    expect(await put(at, pdf, "application/pdf")).toBeGreaterThanOrEqual(400);
  }
  expect((await ask(page, "/admin/research/upload", { do: "finish", item, path: place.path, name: "a.pdf" })).result).toBe("added");
  // The file of one item cannot be taken for another one.
  expect((await ask(page, "/admin/research/upload", { do: "finish", item: other, path: place.path, name: "a.pdf" })).result).toBe("failed");
  // A file that never arrived.
  expect((await ask(page, "/admin/research/upload", { do: "finish", item, path: unused, name: "a.pdf" })).result).toBe("failed");
  for (const path of ["../private-files/x.pdf", "x.pdf", `${place.path}/../x.pdf`, `${place.path}\n`]) {
    expect((await ask(page, "/admin/research/upload", { do: "finish", item, path, name: "a.pdf" })).result, path).toBe("failed");
  }
});

test("odd names of files are shown as text and never become part of an address", async ({ browser }) => {
  test.setTimeout(180_000);
  const { page } = await newOwner(browser);
  await addItem(page, "E2E names", address("names"));
  const names = [
    "वार्षिक प्रतिवेदन २०२६.pdf",
    "../../../etc/passwd.pdf",
    "<img src=x onerror=alert(1)>.pdf",
    `${"long ".repeat(60)}.pdf`,
    "report\u202Efdp.exe.pdf",
    "quote\" ; filename=evil.html.pdf",
    "😀 50% #1?&.PDF",
    "no ending",
  ];
  page.on("dialog", () => { throw new Error("A script ran."); });
  for (const [index, name] of names.entries()) {
    if (index > 0) await button(page, "Replace the PDF").click();
    await page.getByLabel(/PDF file$/).setInputFiles({ name, mimeType: "application/pdf", buffer: samplePdf(`E2E name ${index}`) });
    await button(page, "Upload PDF").click();
    await expect(button(page, "Replace the PDF")).toBeVisible();
    const shown = [...name].slice(0, 200).join("").trim();
    const row = queryRows<{ name: string; path: string }>(
      "select name, path from public.pdf_files order by created_at desc limit 1",
    )[0];
    expect(row?.name.trim()).toBe(shown);
    expect(row?.path).toMatch(/^[0-9a-f-]{36}\.pdf$/);
  }
  const { scrollWidth, clientWidth } = await page.evaluate(() => document.documentElement);
  expect(scrollWidth).toBe(clientWidth);

  // The reader's copy is named after the title, whatever that holds.
  const title = `E2E ../"odd"\u202E <b> नेपाली ${"x".repeat(150)}`;
  await page.getByLabel("Title", { exact: true }).fill(title);
  await page.getByLabel("Summary", { exact: true }).fill("E2E");
  await page.getByLabel("Date", { exact: true }).fill("2020-01-31");
  await button(page, "Publish").click();
  await expect(page.getByText("Published. Visitors can see it now.")).toBeVisible();
  const link = page.locator('a[href^="/files/"]').first();
  const file = await download(page, link);
  expect(file.text).toContain("E2E name 7");
  expect(file.name).toMatch(/नेपाली.*\.pdf$/);
  expect(file.name).not.toMatch(/[\\/:*?"<>|\u202e]/);
});
