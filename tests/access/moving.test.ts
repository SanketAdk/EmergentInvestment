import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { lit, localSupabase, queryRows, visitorClient } from "../../scripts/local-supabase.mts";
import { samplePdf } from "../../scripts/sample-pdf.mts";
import {
  type Client,
  createPerson,
  type Person,
  noteFile,
  removeFiles,
  removeTestData,
  signIn,
  signInWithAuthenticator,
} from "./fixtures";

/* Images of exclusive research never become public, and moving between the two sides. */

const sharedImage = "EI420";
const savedElsewhere = "EI409";
const noSuchItem = "EI404";
const noPassword = "EI428";

const visitor = visitorClient();
let asOwner: Client;
let investor: Person;
let asInvestor: Client;

const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

async function call(name: string, args: Record<string, unknown>): Promise<string> {
  const { data, error } = await asOwner.rpc(name, args);
  if (error) throw error;
  return data as string;
}
const code = async (name: string, args: Record<string, unknown>) =>
  (await asOwner.rpc(name, args)).error?.code;

type Image = { id: string; path: string };
async function addImage(): Promise<Image> {
  const path = `${randomUUID()}.png`;
  noteFile("private-files", path);
  const put = await asOwner.storage.from("private-files").upload(path, png, { contentType: "image/png" });
  if (put.error) throw put.error;
  const { data, error } = await asOwner
    .from("media")
    .insert({ path, alt: "TEST access moving", mime_type: "image/png", width: 1, height: 1 })
    .select("id, path")
    .single();
  if (error) throw error;
  return data as Image;
}
const copyToPublic = async ({ path }: Image) => {
  noteFile("public-images", path);
  const { error } = await asOwner.storage
    .from("private-files")
    .copy(path, path, { destinationBucket: "public-images" });
  return error;
};
const mark = async ({ id }: Image, visibility: string) =>
  (await asOwner.from("media").update({ visibility }).eq("id", id)).error?.code;

const newest = (id: string) =>
  queryRows<{ id: string }>(`
    select id from public.revisions
    where publication_id = ${lit(id)} or page_id = ${lit(id)} order by number desc limit 1
  `)[0]?.id ?? "";

async function newItem(visibility: string, title: string): Promise<string> {
  return call("create_publication", {
    new_kind: "article",
    new_visibility: visibility,
    new_slug: `access-test-${randomUUID()}`,
    new_content: { title },
  });
}
const saveItem = (id: string, title: string, image: Image | null, fileId: string | null = null) =>
  call("save_publication_draft", {
    target_publication: id,
    opened_revision: newest(id),
    new_content: {
      title,
      summary: "TEST",
      date: "2020-01-31",
      category: "",
      tags: [],
      titleNe: "",
      summaryNe: "",
      cover: null,
      fileId,
      body: {
        type: "doc",
        content: image
          ? [{ type: "image", attrs: { mediaId: image.id, alt: "TEST", decorative: false } }]
          : [],
      },
    },
  });
const publishItem = (id: string) =>
  code("publish_publication", { target_publication: id, opened_revision: newest(id) });

async function newPage(title: string, image: Image): Promise<string> {
  const id = await call("create_page", { new_slug: `access-test-${randomUUID()}`, new_title: title });
  await call("save_page_draft", {
    target_page: id,
    opened_revision: newest(id),
    new_content: {
      title,
      searchTitle: "",
      searchDescription: "",
      sections: [{ hidden: true, content: { image: { mediaId: image.id } } }],
    },
  });
  return id;
}
const publishPage = (id: string) =>
  code("publish_page", { target_page: id, opened_revision: newest(id) });

const move = (id: string, to_public: boolean) =>
  asOwner.rpc("move_publication", { target_publication: id, to_public });
const kindOf = (id: string) =>
  queryRows<{ visibility: string; status: string; readers: number }>(`
    select visibility, status,
      (select count(*)::int from public.publication_access a where a.publication_id = p.id) as readers
    from public.publications p where id = ${lit(id)}
  `)[0];
const signs = async (client: Client, bucket: string, path: string) =>
  (await client.storage.from(bucket).createSignedUrl(path, 60)).error === null;
const sees = async (client: Client, id: string) =>
  (await client.from("publications").select("id").eq("id", id)).data?.length === 1;

beforeAll(async () => {
  await removeFiles();
  removeTestData();
  investor = await createPerson("investor");
  asInvestor = (await signIn(investor)).reader;
  asOwner = (await signInWithAuthenticator(await createPerson("owner"))).reader;
});

afterAll(async () => {
  await removeFiles();
  removeTestData();
});

describe("an image of exclusive research", () => {
  let secret: string;
  let image: Image;
  beforeEach(async () => {
    [secret, image] = [await newItem("selected", "TEST secret"), await addImage()];
    await saveItem(secret, "TEST secret", image);
  });

  test("is refused on a page and in a public item, already as a draft", async () => {
    const page = await newPage("TEST page", image);
    expect(await publishPage(page)).toBe(sharedImage);
    const open = await newItem("public", "TEST open");
    await saveItem(open, "TEST open", image);
    expect(await publishItem(open)).toBe(sharedImage);
    expect(await sees(visitor, open)).toBe(false);
    expect((await visitor.from("pages").select("id").eq("id", page)).data).toEqual([]);
    expect((await visitor.from("media").select("id").eq("id", image.id)).data).toEqual([]);
    expect(await call("exclusive_image_uses", { images: [image.id] })).toEqual([
      { title: "TEST secret" },
    ]);
  });

  test("still counts when only an old version holds it", async () => {
    await saveItem(secret, "TEST secret", null);
    expect(await publishItem(secret)).toBeUndefined();
    expect(await publishPage(await newPage("TEST page", image))).toBe(sharedImage);
  });

  test("cannot be marked public, copied to the public bucket or put in the settings", async () => {
    expect(await mark(image, "public")).toBe(sharedImage);
    expect(await copyToPublic(image)).not.toBeNull();
    const direct = await asOwner.storage
      .from("public-images")
      .upload(image.path, png, { contentType: "image/png" });
    expect(direct.error).not.toBeNull();
    const { data } = await asOwner.from("site_settings").select("value").eq("key", "logo").single();
    const set = await asOwner
      .from("site_settings")
      .update({ value: { image: { mediaId: image.id } } })
      .eq("key", "logo");
    expect(set.error?.code).toBe(sharedImage);
    const after = await asOwner.from("site_settings").select("value").eq("key", "logo").single();
    expect(after.data).toEqual(data);
  });

  test("cannot be published in the portal while the public site uses it", async () => {
    const other = await addImage();
    expect(await publishPage(await newPage("TEST page", other))).toBeUndefined();
    await saveItem(secret, "TEST secret", other);
    expect(await publishItem(secret)).toBe(sharedImage);
  });

  test("an image that nothing exclusive uses becomes public as before", async () => {
    const free = await addImage();
    expect(await mark(free, "public")).toBeUndefined();
    expect(await copyToPublic(free)).toBeNull();
    expect(await publishPage(await newPage("TEST page", free))).toBeUndefined();
  });
});

/** Publishes a page in a transaction that stays open until `finish` is called. */
async function publishSlowly(page: string) {
  const psql = spawn("psql", [localSupabase().dbUrl, "-X", "-q", "-A", "-t", "-v", "ON_ERROR_STOP=1"]);
  const ended = new Promise<number | null>((done) => psql.on("close", done));
  const held = new Promise<void>((done, fail) => {
    psql.stdout.on("data", (text: Buffer) => text.includes("held") && done());
    void ended.then(() => fail(new Error("The transaction ended too early")));
  });
  psql.stdin.write(`
    begin;
    update public.pages set status = 'published', published_at = now(), sections = (
      select content -> 'sections' from public.revisions where page_id = ${lit(page)} order by number desc limit 1
    ) where id = ${lit(page)};
    select 'held';
  `);
  await held;
  return {
    finish: async () => {
      psql.stdin.end("commit;\n");
      expect(await ended).toBe(0);
    },
  };
}

describe("two people at the same moment", () => {
  /** Starts the second one while the first is not finished, and answers how it ended. */
  async function meanwhile<Answer>(page: string, second: () => PromiseLike<Answer>): Promise<Answer> {
    const first = await publishSlowly(page);
    const answer = Promise.resolve(second());
    await new Promise((done) => setTimeout(done, 700));
    await first.finish();
    return answer;
  }

  test("an image never ends on a page and in published exclusive research", async () => {
    const image = await addImage();
    const secret = await newItem("selected", "TEST at once");
    const page = await newPage("TEST page at once", image);
    const other = await meanwhile(page, async () => {
      await saveItem(secret, "TEST at once", image);
      return publishItem(secret);
    });
    expect(other).toBe(sharedImage);
    expect(kindOf(secret)).toMatchObject({ status: "draft" });
  });

  test("an item does not become exclusive while a page takes its image", async () => {
    const image = await addImage();
    const id = await newItem("public", "TEST moving at once");
    await saveItem(id, "TEST moving at once", image);
    const page = await newPage("TEST page meanwhile", image);
    const answer = await meanwhile(page, () => move(id, false));
    expect(answer.data).toEqual([{ place: "page", title: "TEST page meanwhile" }]);
    expect(kindOf(id)).toMatchObject({ visibility: "public" });
  });
});

describe("moving", () => {
  test("a public item becomes exclusive for nobody, and its files close at once", async () => {
    const [id, image] = [await newItem("public", "TEST moved"), await addImage()];
    const path = `${randomUUID()}.pdf`;
    noteFile("private-pdfs", path);
    const put = await asOwner.storage
      .from("private-pdfs")
      .upload(path, samplePdf(), { contentType: "application/pdf" });
    expect(put.error).toBeNull();
    const pdf = await asOwner
      .from("pdf_files")
      .insert({ publication_id: id, path, name: "TEST.pdf", size_bytes: 1000 })
      .select("id")
      .single();
    await saveItem(id, "TEST moved", image, pdf.data?.id ?? null);
    expect(await publishItem(id)).toBeUndefined();
    const opens = (client: Client) =>
      Promise.all([
        sees(client, id),
        signs(client, "private-pdfs", path),
        signs(client, "private-files", image.path),
      ]);
    expect(await opens(visitor)).toEqual([true, true, true]);
    const before = newest(id);

    expect((await move(id, false)).data).toEqual([]);
    expect(kindOf(id)).toEqual({ visibility: "selected", status: "draft", readers: 0 });
    for (const client of [visitor, asInvestor]) expect(await opens(client)).toEqual([false, false, false]);

    // A tab from before the move cannot publish, and a second move is refused.
    const old = { target_publication: id, opened_revision: before };
    expect(await code("publish_publication", old)).toBe(savedElsewhere);
    expect((await move(id, false)).error?.code).toBe(noSuchItem);

    // Its PDF was open to everybody, so it needs a password first.
    expect(await publishItem(id)).toBe(noPassword);
    expect(kindOf(id)).toEqual({ visibility: "selected", status: "draft", readers: 0 });
    for (const client of [visitor, asInvestor]) expect(await opens(client)).toEqual([false, false, false]);
    const sealed = `v1.${"a".repeat(16)}.${"a".repeat(26)}.${"a".repeat(22)}`;
    expect(await code("create_pdf_password", { item: id, new_sealed: sealed })).toBeUndefined();

    // Published again, it is still for nobody.
    expect(await publishItem(id)).toBeUndefined();
    for (const client of [visitor, asInvestor]) expect(await opens(client)).toEqual([false, false, false]);
  });

  test("an exclusive item becomes a public draft, and its investors lose it", async () => {
    const id = await newItem("selected", "TEST opened");
    await saveItem(id, "TEST opened", null);
    await publishItem(id);
    await asOwner.from("publication_access").insert({ publication_id: id, investor_id: investor.id });
    expect(await sees(asInvestor, id)).toBe(true);

    expect((await move(id, true)).data).toEqual([]);
    expect(kindOf(id)).toEqual({ visibility: "public", status: "draft", readers: 0 });
    for (const client of [visitor, asInvestor]) expect(await sees(client, id)).toBe(false);
    expect(await publishItem(id)).toBeUndefined();
    expect(await sees(visitor, id)).toBe(true);
  });

  test("stops and says where, while the other side uses one of its images", async () => {
    const image = await addImage();
    const id = await newItem("public", "TEST with image");
    await saveItem(id, "TEST with image", image);
    // Only in an old version now, which counts too.
    await saveItem(id, "TEST with image", null);
    await publishItem(id);
    expect(await publishPage(await newPage("TEST page here", image))).toBeUndefined();
    expect((await move(id, false)).data).toEqual([{ place: "page", title: "TEST page here" }]);
    expect(kindOf(id)).toMatchObject({ visibility: "public", status: "published" });

    const shared = await addImage();
    const [one, two] = [await newItem("selected", "TEST one"), await newItem("investors", "TEST two")];
    await saveItem(one, "TEST one", shared);
    await saveItem(two, "TEST two", shared);
    expect((await move(one, true)).data).toEqual([{ place: "research", title: "TEST two" }]);
    expect(kindOf(one)).toMatchObject({ visibility: "selected" });
  });

  test("stops while a public copy of an image is left, also one without a mark", async () => {
    const image = await addImage();
    const id = await newItem("public", "TEST copied");
    await saveItem(id, "TEST copied", image);
    expect(await copyToPublic(image)).toBeNull();
    expect((await move(id, false)).data).toEqual([{ place: "public copy", title: "" }]);
    await asOwner.storage.from("public-images").remove([image.path]);
    await mark(image, "public");
    expect((await move(id, false)).data).toEqual([{ place: "public copy", title: "" }]);
    await mark(image, "private");
    expect((await move(id, false)).data).toEqual([]);
  });

  test("refuses an unknown item and an unclear direction", async () => {
    expect((await move(randomUUID(), true)).error?.code).toBe(noSuchItem);
    const id = await newItem("selected", "TEST unclear");
    expect(
      (await asOwner.rpc("move_publication", { target_publication: id, to_public: null })).error?.code,
    ).toBe("22004");
  });
});
