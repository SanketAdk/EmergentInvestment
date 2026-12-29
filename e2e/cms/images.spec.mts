import { randomUUID } from "node:crypto";
import { crc32, deflateSync } from "node:zlib";
import { expect, type Page, test } from "@playwright/test";
import { adminClient, lit, localSupabase, queryRows, runSql } from "../../scripts/local-supabase.mts";
import {
  createPerson,
  heading,
  investorPage,
  logIn,
  newVisitor,
  removePeople,
} from "../accounts/people.mts";
import { change, made, record, sqlList } from "../made.mts";
import {
  addPage,
  address,
  button,
  cleanUp,
  newestContent,
  newOwner,
  removePages,
  saved,
  upToDate,
} from "./pages.mts";

type Media = { id: string; path: string; visibility: string; width: number; height: number };
const media = (alt: string) =>
  queryRows<Media>(
    `select id, path, visibility, width, height from public.media where alt = ${lit(alt)}`,
  );

/** The one image with this description. Fails when it is not there. */
function storedImage(alt: string): Media {
  const [image, ...others] = media(alt);
  if (!image || others.length > 0) throw new Error(`Expected one image described as "${alt}".`);
  return image;
}

async function removeImages(): Promise<void> {
  const mine = `alt in (${sqlList(made().images)})`;
  const paths = queryRows<Media>(`select path from public.media where ${mine}`).map(
    ({ path }) => path,
  );
  if (paths.length > 0) {
    for (const bucket of ["private-files", "public-images"]) {
      await adminClient().storage.from(bucket).remove(paths);
    }
  }
  runSql(`delete from public.media where ${mine};`);
  change({ images: [] });
}

test.beforeAll(async () => {
  removePages();
  removePeople();
  await removeImages();
});
test.afterAll(async ({ browser }) => {
  await cleanUp(browser);
  await removeImages();
});

/** A real image, with words hidden in it as a camera hides the place. */
function png(width: number, height: number): Buffer {
  const part = (name: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(name), data]);
    const [size, sum] = [Buffer.alloc(4), Buffer.alloc(4)];
    size.writeUInt32BE(data.length);
    sum.writeUInt32BE(crc32(body));
    return Buffer.concat([size, body, sum]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  // 8 bits, grey.
  header.set([8, 0, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    part("IHDR", header),
    part("tEXt", Buffer.from("Comment\0E2E-HIDDEN-PLACE")),
    part("IDAT", deflateSync(Buffer.alloc((width + 1) * height, 0))),
    part("IEND", Buffer.alloc(0)),
  ]);
}

const file = (buffer: Buffer) => ({ name: "e2e.png", mimeType: "image/png", buffer });

/** Fills in the open image box. */
async function upload(page: Page, alt: string, buffer = png(300, 200)): Promise<void> {
  record("images", alt);
  await page.getByLabel("Image file").setInputFiles(file(buffer));
  await page.getByLabel("Description of the image").last().fill(alt);
  await button(page, "Add image").click();
}

/** The original must have them, or this proves nothing. */
async function expectNoHiddenDetails(path: string): Promise<void> {
  const stored = await adminClient().storage.from("private-files").download(path);
  expect(stored.error).toBeNull();
  if (!stored.data) throw new Error("The stored image was not downloaded.");
  const bytes = Buffer.from(await stored.data.arrayBuffer());
  expect(bytes.length).toBeGreaterThan(0);
  expect(bytes.includes("E2E-HIDDEN")).toBe(false);
}

const publicAddress = (path: string) =>
  `${localSupabase().apiUrl}/storage/v1/object/public/public-images/${path}`;
const isPublic = async (path: string) => (await fetch(publicAddress(path))).ok;

/** Whether the browser really drew it. */
const drawnWidth = (page: Page, alt: string) =>
  page.getByRole("img", { name: alt }).evaluate((image: HTMLImageElement) => image.naturalWidth);

const ask = (page: Page, to: "pages" | "images", body: unknown) =>
  page.evaluate(
    async ([path, text]) => {
      const response = await fetch(path, { method: "POST", body: text });
      return { status: response.status, reply: await response.json() };
    },
    [`/admin/${to}/request`, JSON.stringify(body)] as const,
  );

test("an image is checked, made smaller, kept private, published and taken back", async ({ browser }) => {
  const { page } = await newOwner(browser);
  const visitor = await newVisitor(browser);
  const investor = await investorPage(browser, await createPerson("investor"));
  const alt = `E2E image ${randomUUID()}`;
  const slug = address("image");
  await addPage(page, "E2E image", slug);
  await button(page, "Add “Text with image”").click();
  await page.getByLabel("Heading", { exact: true }).fill("E2E image");
  await button(page, "Publish").click();
  await expect(page.getByText("Choose an image.")).toBeVisible();

  await upload(page, alt, Buffer.from("<script>alert(1)</script>"));
  await expect(page.getByText(/This file cannot be opened as an image/)).toBeVisible();
  expect(media(alt)).toHaveLength(0);

  const original = png(3000, 1500);
  // Otherwise the check of the stored file below proves nothing.
  expect(original.includes("E2E-HIDDEN")).toBe(true);
  await upload(page, alt, original);
  await expect(button(page, "Choose another image")).toBeVisible();
  await expect.poll(() => drawnWidth(page, alt)).toBe(2000);
  const image = storedImage(alt);
  expect(image).toMatchObject({ visibility: "private", width: 2000, height: 1000 });
  await expectNoHiddenDetails(image.path);

  // Private: the owner gets a short link, and anyone else "not found".
  const status = async (who: Page) =>
    (await who.request.get(`/files/${image.id}`, { maxRedirects: 0 })).status();
  expect(await status(page)).toBe(302);
  expect(await status(visitor)).toBe(404);
  expect(await status(investor)).toBe(404);
  expect(await isPublic(image.path)).toBe(false);

  await button(page, "Preview").click();
  const drawn = page.frameLocator("iframe").getByRole("img", { name: alt });
  await drawn.scrollIntoViewIfNeeded();
  await expect
    .poll(() => drawn.evaluate((element: HTMLImageElement) => element.naturalWidth))
    .toBe(2000);
  expect(await isPublic(image.path)).toBe(false);

  await page.getByRole("link", { name: "Back to editing" }).click();
  await expect(button(page, "Publish")).toBeEnabled();
  await button(page, "Publish").click();
  await expect(upToDate(page)).toBeVisible();
  await visitor.goto(`/${slug}`);
  await expect(visitor.getByRole("img", { name: alt })).toHaveAttribute(
    "src",
    publicAddress(image.path),
  );
  expect(await isPublic(image.path)).toBe(true);
  // Public now, but the private file still opens only for the owner.
  expect(await status(visitor)).toBe(404);
  expect(await status(investor)).toBe(404);

  page.once("dialog", (dialog) => dialog.accept());
  await button(page, "Take off the site").click();
  // From the first moment that the owner is told so, the file is gone.
  await expect(page.getByText(/^Taken off the site\./)).toBeVisible();
  expect(await isPublic(image.path)).toBe(false);
  await expect(upToDate(page)).toBeVisible();
  expect(storedImage(alt).visibility).toBe("private");
  expect(await status(page)).toBe(302);
});

test("a small image, which keeps its size, loses its hidden details too", async ({ browser }) => {
  const { page } = await newOwner(browser);
  const alt = `E2E small ${randomUUID()}`;
  await addPage(page, "E2E small", address("small"));
  await button(page, "Add “Text with image”").click();
  const original = png(300, 200);
  expect(original.includes("E2E-HIDDEN")).toBe(true);
  await upload(page, alt, original);
  await expect(button(page, "Choose another image")).toBeVisible();
  const image = storedImage(alt);
  expect(image).toMatchObject({ width: 300, height: 200 });
  await expectNoHiddenDetails(image.path);
});

test("the owner is told when an image is still public, and can try again", async ({ browser }) => {
  const { page } = await newOwner(browser);
  await addPage(page, "E2E left", address("left"));
  await button(page, "Add “Large heading”").click();
  await page.getByLabel("Heading", { exact: true }).fill("E2E left");
  await button(page, "Publish").click();
  await expect(upToDate(page)).toBeVisible();

  // The real answer, held back for a moment, and changed to say that an image is left.
  let release = () => {};
  const held = new Promise<void>((done) => {
    release = done;
  });
  await page.route("**/admin/pages/request", async (route) => {
    const response = await route.fetch();
    await held;
    await route.fulfill({ response, json: { ...(await response.json()), imagesLeft: true } });
  });
  page.once("dialog", (dialog) => dialog.accept());
  await button(page, "Take off the site").click();
  // The answer to Publish must not look like the answer to this.
  await expect(upToDate(page)).toHaveCount(0);
  release();
  const notFinished = page.getByText("Not finished: an image that was on the site is still public.");
  await expect(notFinished).toBeVisible();
  await expect(upToDate(page)).toHaveCount(0);
  await button(page, "Try again").click();
  await expect(button(page, "Try again")).toBeEnabled();
  await expect(notFinished).toBeVisible();

  await page.unroute("**/admin/pages/request");
  await button(page, "Try again").click();
  await expect(upToDate(page)).toBeVisible();
  await expect(notFinished).toHaveCount(0);
});

test("an image stays public while any live page shows it", async ({ browser }) => {
  const { page } = await newOwner(browser);
  const alt = `E2E shared ${randomUUID()}`;
  const first = await addPage(page, "E2E shared one", address("one"));
  await button(page, "Add “Text with image”").click();
  await page.getByLabel("Heading", { exact: true }).fill("E2E shared");
  await upload(page, alt);
  await expect(button(page, "Choose another image")).toBeVisible();
  await button(page, "Publish").click();
  await expect(upToDate(page)).toBeVisible();
  const { path } = storedImage(alt);

  // The same content on a second page.
  const content = JSON.parse(newestContent(first));
  const second = await addPage(page, "E2E shared two", address("two"));
  const opened = () =>
    queryRows<{ id: string }>(
      `select id from public.revisions where page_id = ${lit(second)} order by number desc limit 1`,
    )[0]?.id;
  const publishSecond = async (sections: unknown) => {
    const draft = { ...content, title: "E2E shared two", sections };
    const answer = await ask(page, "pages", { do: "publish", id: second, opened: opened(), page: draft });
    // The whole answer, so that a refusal says why.
    expect(answer.reply, JSON.stringify(answer.reply)).toMatchObject({ result: "done" });
  };
  const hide = async (hidden: boolean) =>
    expect((await ask(page, "pages", { do: "hide", id: second, hidden })).status).toBe(200);

  await publishSecond(content.sections);
  expect((await ask(page, "pages", { do: "unpublish", id: first })).status).toBe(200);
  expect(await isPublic(path)).toBe(true);
  await hide(true);
  expect(await isPublic(path)).toBe(false);
  await hide(false);
  expect(await isPublic(path)).toBe(true);
  // Hiding only the section takes it away too. A page needs one section that visitors see.
  const words = {
    id: randomUUID(),
    type: "hero",
    version: 1,
    hidden: false,
    theme: "light",
    arrangement: "left",
    content: { heading: "E2E still here", intro: "", buttonLabel: "", buttonLink: "" },
  };
  await publishSecond([
    words,
    ...content.sections.map((section: object) => ({ ...section, hidden: true })),
  ]);
  expect(await isPublic(path)).toBe(false);
});

test("an image is put inside text and described", async ({ browser }) => {
  const { page } = await newOwner(browser);
  const alt = `E2E inside ${randomUUID()}`;
  const id = await addPage(page, "E2E inside", address("inside"));
  await button(page, "Add “Text”").click();
  await button(page, "Image").click();
  await upload(page, alt);
  const image = page.getByRole("img", { name: alt });
  await expect(image).toBeVisible();
  await image.click();
  await button(page, "Describe image").click();
  await page.getByLabel("Description of the image").fill("E2E better words");
  await button(page, "Save description").click();
  await button(page, "Save draft").click();
  await expect(saved(page)).toBeVisible();
  const content = newestContent(id);
  expect(content).toContain(storedImage(alt).id);
  expect(content).toContain("E2E better words");

  await page.reload();
  await button(page, "Edit section 1").click();
  await expect(page.getByRole("img", { name: "E2E better words" })).toBeVisible();
});

test("an upload after the session has ended keeps the choice on the screen", async ({ browser }) => {
  const { person, page } = await newOwner(browser);
  const alt = `E2E session ${randomUUID()}`;
  await addPage(page, "E2E image session", address("image-session"));
  await button(page, "Add “Text with image”").click();
  runSql(`delete from auth.sessions where user_id = ${lit(person.id)};`);
  await upload(page, alt);
  await expect(page.getByText("You have been logged out. Nothing you typed here is lost.")).toBeVisible();
  await expect(page.getByLabel("Description of the image")).toHaveValue(alt);
  expect(media(alt)).toHaveLength(0);
});

test("old uploads that no saved version uses are cleaned up", async ({ browser }) => {
  const { page } = await newOwner(browser);
  await addPage(page, "E2E clean", address("clean"));
  const used = `E2E used ${randomUUID()}`;
  const unused = `E2E unused ${randomUUID()}`;
  const recent = `E2E recent ${randomUUID()}`;
  await button(page, "Add “Text with image”").click();
  for (const alt of [unused, used]) {
    if (await button(page, "Choose another image").isVisible()) {
      await button(page, "Choose another image").click();
    }
    await upload(page, alt);
    await expect(button(page, "Choose another image")).toBeVisible();
  }
  await button(page, "Save draft").click();
  await expect(saved(page)).toBeVisible();
  const { path } = storedImage(unused);
  const download = () => adminClient().storage.from("private-files").download(path);
  // There now, so that "gone" below means something.
  expect((await download()).error).toBeNull();
  runSql(`
    update public.media set created_at = now() - interval '8 days'
    where alt in (${lit(used)}, ${lit(unused)});
  `);

  // The next upload starts it.
  await button(page, "Choose another image").click();
  await upload(page, recent);
  await expect(button(page, "Choose another image")).toBeVisible();
  await expect.poll(() => media(unused)).toHaveLength(0);
  expect((await download()).error).not.toBeNull();
  expect(media(used)).toHaveLength(1);
  expect(media(recent)).toHaveLength(1);
});

test("only the owner, after the code, can add an image", async ({ browser }) => {
  const { person, page: owner } = await newOwner(browser);
  const visitor = await newVisitor(browser);
  await visitor.goto("/login");
  const investor = await investorPage(browser, await createPerson("investor"));
  const halfway = await newVisitor(browser);
  await logIn(halfway, "/admin", person.email, person.password);
  await expect(heading(halfway, "Enter your code")).toBeVisible();

  const start = { do: "start", type: "image/png" };
  const finish = { do: "finish", name: `${randomUUID()}.png`, alt: "E2E refused", decorative: false };
  for (const [who, page] of Object.entries({ visitor, investor, halfway })) {
    for (const request of [start, finish]) {
      expect(await ask(page, "images", request), `${request.do} by ${who}`).toEqual({
        status: 401,
        reply: { result: "signed-out" },
      });
    }
  }
  expect(media("E2E refused")).toHaveLength(0);
  // The same request does work for the owner. Then the server looks inside the file.
  const { reply } = await ask(owner, "images", start);
  expect(reply.result).toBe("ready");
  const body = new FormData();
  body.append("", new Blob(["<svg onload='alert(1)'/>"], { type: "image/png" }));
  expect((await fetch(reply.address, { method: "PUT", body })).ok).toBe(true);
  const refused = await ask(owner, "images", { ...finish, name: reply.name });
  expect(refused.reply.message).toMatch(/not an image that the site can use/);
  expect(media("E2E refused")).toHaveLength(0);
  expect((await adminClient().storage.from("private-files").download(reply.name)).error).not.toBeNull();
});
