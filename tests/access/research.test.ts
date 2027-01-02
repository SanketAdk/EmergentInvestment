import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { changeProfile, lit, queryRows, runSql, visitorClient } from "../../scripts/local-supabase.mts";
import { samplePdf } from "../../scripts/sample-pdf.mts";
import {
  admin,
  type Client,
  createItems,
  createPerson,
  type ItemName,
  itemNames,
  type Person,
  noteFile,
  removeFiles,
  removeTestData,
  signIn,
  signInWithAuthenticator,
} from "./fixtures";

/* Who may open which file, and the functions that publish. */

const refused = "42501"; // permission denied, or a policy said no
const brokenRule = "23514"; // a check in the database failed
const taken = "23505";
const noSuchItem = "EI404";
const savedElsewhere = "EI409";

// The same as for the items themselves in matrix.test.ts: files follow their item.
const matrix = {
  visitor: ["public"],
  "investor with a grant": ["public", "investors", "selected"],
  "investor without a grant": ["public", "investors"],
  "disabled investor": ["public"],
  "investor on a temporary password": ["public"],
  "owner without the authenticator step": ["public"],
  "owner with the authenticator step": itemNames,
} satisfies Record<string, readonly ItemName[]>;
// But never the original of an exclusive PDF. An investor gets a copy made for
// them: see pdf-copies.test.ts.
const opensPdf = (who: Who, name: ItemName) =>
  who === "owner with the authenticator step" || (name === "public" && matrix[who].length > 0);
type Who = keyof typeof matrix;
const everyone = Object.keys(matrix) as Who[];
const everyoneElse = everyone.filter((who) => who !== "owner with the authenticator step");

type Bucket = "private-pdfs" | "private-files";
const stored: Record<Bucket, string[]> = { "private-pdfs": [], "private-files": [] };
const clients = {} as Record<Who, Client>;
const files = {} as Record<ItemName, { pdf: string; image: string; imageId: string }>;
const seen: Record<string, Record<string, string>> = {};
let items: Record<ItemName, string>;
let granted: Person;
let asOwner: Client;

const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

async function put(bucket: Bucket, body: Buffer): Promise<string> {
  const isPdf = bucket === "private-pdfs";
  const path = `${randomUUID()}.${isPdf ? "pdf" : "png"}`;
  noteFile(bucket, path);
  const { error } = await admin.storage
    .from(bucket)
    .upload(path, body, { contentType: isPdf ? "application/pdf" : "image/png" });
  if (error) throw error;
  stored[bucket].push(path);
  return path;
}

async function addImage(): Promise<{ id: string; path: string }> {
  const path = await put("private-files", png);
  const [row] = queryRows<{ id: string }>(`select gen_random_uuid() as id`);
  const id = row?.id ?? "";
  runSql(`
    insert into public.media (id, path, alt, mime_type, width, height)
    values (${lit(id)}, ${lit(path)}, 'TEST access research', 'image/png', 1, 1);
  `);
  return { id, path };
}

const canSign = async (client: Client, bucket: Bucket, path: string) =>
  (await client.storage.from(bucket).createSignedUrl(path, 60)).error === null;

beforeAll(async () => {
  await removeFiles();
  removeTestData();
  granted = await createPerson("investor");
  const notGranted = await createPerson("investor");
  const disabled = await createPerson("investor");
  const temporary = await createPerson("investor", { mustChange: true });
  const owner = await createPerson("owner");
  items = createItems(granted);
  for (const name of itemNames) {
    const [pdf, image] = [await put("private-pdfs", samplePdf()), await addImage()];
    files[name] = { pdf, image: image.path, imageId: image.id };
    runSql(`
      update public.publications
      set file_path = ${lit(pdf)}, image_ids = array[${lit(image.id)}]::uuid[]
      where id = ${lit(items[name])};
    `);
  }

  clients.visitor = visitorClient();
  clients["investor with a grant"] = (await signIn(granted)).reader;
  clients["investor without a grant"] = (await signIn(notGranted)).reader;
  clients["disabled investor"] = (await signIn(disabled)).reader;
  clients["investor on a temporary password"] = (await signIn(temporary)).reader;
  asOwner = (await signInWithAuthenticator(owner)).reader;
  clients["owner with the authenticator step"] = asOwner;
  clients["owner without the authenticator step"] = (await signIn(owner)).reader;
  changeProfile(disabled.id, { status: "disabled" });
});

afterAll(async () => {
  await removeFiles();
  removeTestData();
  console.table(seen);
});

describe.each(everyone)("%s", (who) => {
  test("opens the image of exactly the items they may read, and the PDF only of public ones", async () => {
    const opened = await Promise.all(
      itemNames.map(async (name) => {
        const { pdf, image, imageId } = files[name];
        const [signsPdf, signsImage, row] = await Promise.all([
          canSign(clients[who], "private-pdfs", pdf),
          canSign(clients[who], "private-files", image),
          clients[who].from("media").select("id").eq("id", imageId),
        ]);
        expect(row.error).toBeNull();
        return { name, answers: [signsPdf, signsImage, row.data?.length === 1] };
      }),
    );
    seen[who] = Object.fromEntries(
      opened.map(({ name, answers }) => [name, answers[0] ? "yes" : answers[1] ? "image" : "-"]),
    );
    const may: readonly ItemName[] = matrix[who];
    expect(opened).toEqual(
      itemNames.map((name) => ({
        name,
        answers: [opensPdf(who, name), may.includes(name), may.includes(name)],
      })),
    );
  });

  test("lists no other file names", async () => {
    const may: readonly ItemName[] = matrix[who];
    for (const [bucket, file] of [["private-pdfs", "pdf"], ["private-files", "image"]] as const) {
      const { data } = await clients[who].storage.from(bucket).list("", { limit: 1000 });
      const mine = (data ?? []).map(({ name }) => name).filter((name) => stored[bucket].includes(name));
      const shown = may.filter((name) => file === "image" || opensPdf(who, name));
      expect(mine.sort(), bucket).toEqual(shown.map((name) => files[name][file]).sort());
    }
  });
});

describe.each(everyoneElse)("%s", (who) => {
  test("adds, replaces and deletes no PDF, and reads nothing about uploads", async () => {
    const bucket = clients[who].storage.from("private-pdfs");
    const path = `${randomUUID()}.pdf`;
    const type = { contentType: "application/pdf" };
    expect((await bucket.upload(path, samplePdf(), type)).error).not.toBeNull();
    expect((await bucket.createSignedUploadUrl(path)).error).not.toBeNull();
    expect((await bucket.update(files.public.pdf, samplePdf(), type)).error).not.toBeNull();
    await bucket.remove([files.public.pdf]);
    expect(await canSign(asOwner, "private-pdfs", files.public.pdf)).toBe(true);

    expect((await clients[who].from("pdf_files").select("id")).data ?? []).toEqual([]);
    const row = { publication_id: items.public, path, name: "x", size_bytes: 1 };
    expect((await clients[who].from("pdf_files").insert(row)).error?.code).toBe(refused);
    expect((await clients[who].rpc("storage_used")).error?.code).toBe(refused);
  });

  test("cannot make, change or publish research", async () => {
    const target_publication = items.public;
    const opened_revision = randomUUID();
    const calls = [
      clients[who].rpc("create_publication", {
        new_kind: "document",
        new_visibility: "public",
        new_slug: "access-test-x",
        new_content: { title: "x" },
      }),
      clients[who].rpc("save_publication_draft", {
        target_publication,
        opened_revision,
        new_content: { title: "x" },
      }),
      clients[who].rpc("publish_publication", { target_publication, opened_revision }),
      clients[who].rpc("unpublish_publication", { target_publication }),
      clients[who].rpc("set_publication_address", { target_publication, new_slug: "access-test-x" }),
      clients[who].rpc("set_publication_readers", {
        target_publication: items.investors,
        opened_everyone: true,
        opened_investors: [],
        new_everyone: false,
        new_investors: [granted.id],
      }),
      clients[who].rpc("move_publication", { target_publication: items.investors, to_public: true }),
      clients[who].rpc("exclusive_image_uses", { images: [files.investors.imageId] }),
    ];
    for (const { error } of await Promise.all(calls)) expect(error?.code).toBe(refused);
  });
});

test("removing access closes the files at once, in a session that is open", async () => {
  const investor = clients["investor with a grant"];
  const { pdf, image } = files.selected;
  const row = { publication_id: items.selected, investor_id: granted.id };
  const sees = async () =>
    (await investor.from("publications").select("id").eq("id", items.selected)).data?.length === 1;
  expect(await canSign(investor, "private-files", image)).toBe(true);
  expect(await sees()).toBe(true);
  const removed = await asOwner.from("publication_access").delete().match(row).select("investor_id");
  expect(removed.data).toHaveLength(1);
  expect(await canSign(investor, "private-files", image)).toBe(false);
  expect(await sees()).toBe(false);
  expect((await asOwner.from("publication_access").insert(row)).error).toBeNull();
  expect(await canSign(investor, "private-files", image)).toBe(true);
  // The original stays closed the whole time.
  expect(await canSign(investor, "private-pdfs", pdf)).toBe(false);
});

describe("choosing the readers of an exclusive item", () => {
  type Readers = { everyone: boolean; investors: string[] };
  const nobody: Readers = { everyone: false, investors: [] };
  const all: Readers = { everyone: true, investors: [] };
  let named: Readers;
  let other: Person;
  let otherReader: Client;

  const set = async (opened: Readers, next: Readers, target = items.selected) =>
    (
      await asOwner.rpc("set_publication_readers", {
        target_publication: target,
        opened_everyone: opened.everyone,
        opened_investors: opened.investors,
        new_everyone: next.everyone,
        new_investors: next.investors,
      })
    ).error?.code;
  /** The item and its image, for one reader. Both or none, and never the original PDF. */
  const reads = async (client: Client) => {
    const answers = await Promise.all([
      client
        .from("publications")
        .select("id")
        .eq("id", items.selected)
        .then(({ data }) => data?.length === 1),
      canSign(client, "private-files", files.selected.image),
    ]);
    expect(await canSign(client, "private-pdfs", files.selected.pdf)).toBe(false);
    expect(new Set(answers).size).toBe(1);
    return answers[0];
  };
  const who = async () =>
    Promise.all([reads(clients["investor with a grant"]), reads(otherReader), reads(clients.visitor)]);

  beforeAll(async () => {
    named = { everyone: false, investors: [granted.id] };
    other = await createPerson("investor");
    otherReader = (await signIn(other)).reader;
  });

  test("works at once, for exactly the people chosen", async () => {
    expect(await who()).toEqual([true, false, false]);
    expect(await set(named, { everyone: false, investors: [other.id, other.id] })).toBeUndefined();
    expect(await who()).toEqual([false, true, false]);
    expect(await set({ everyone: false, investors: [other.id] }, nobody)).toBeUndefined();
    expect(await who()).toEqual([false, false, false]);
    expect(await set(nobody, all)).toBeUndefined();
    expect(await who()).toEqual([true, true, false]);
    // No names were kept from before.
    expect(await set(all, named)).toBeUndefined();
    expect(await who()).toEqual([true, false, false]);
  });

  test("never brings back a reader from an old screen", async () => {
    expect(await set(named, nobody)).toBeUndefined();
    expect(await set(named, named)).toBe(savedElsewhere);
    expect(await set(all, named)).toBe(savedElsewhere);
    expect(await who()).toEqual([false, false, false]);
    expect(await set(nobody, named)).toBeUndefined();
  });

  test("refuses a public item, an unknown one, and anyone who is not an investor", async () => {
    expect(await set(nobody, named, items.public)).toBe(noSuchItem);
    expect(await set(nobody, named, randomUUID())).toBe(noSuchItem);
    const [owner] = queryRows<{ id: string }>(
      "select id from public.profiles where role = 'owner' limit 1",
    );
    for (const id of [owner?.id ?? "", randomUUID()]) {
      expect(await set(named, { everyone: false, investors: [id] })).toBe(brokenRule);
    }
    // All or nothing.
    expect(await who()).toEqual([true, false, false]);
  });
});

describe("publishing", () => {
  const visitor = visitorClient();
  let item: string;

  async function call(name: string, args: Record<string, unknown>): Promise<string> {
    const { data, error } = await asOwner.rpc(name, args);
    if (error) throw error;
    return data as string;
  }
  const versions = () =>
    queryRows<{ id: string; number: number; published: boolean }>(`
      select id, number, published_at is not null as published
      from public.revisions where publication_id = ${lit(item)} order by number
    `);
  const newest = () => versions().at(-1)?.id ?? "";
  const save = (content: object, opened = newest()) =>
    call("save_publication_draft", {
      target_publication: item,
      opened_revision: opened,
      new_content: content,
    });
  const publish = (opened = newest()) =>
    call("publish_publication", { target_publication: item, opened_revision: opened });
  const live = async () =>
    (await visitor.from("publications").select("title, tags, published_at").eq("id", item)).data;

  /** As the server does after an upload. */
  async function addPdf(owned = item): Promise<{ id: string; path: string }> {
    const path = await put("private-pdfs", samplePdf());
    const { data, error } = await asOwner
      .from("pdf_files")
      .insert({ publication_id: owned, path, name: "TEST.pdf", size_bytes: 1000 })
      .select("id, path")
      .single();
    if (error) throw error;
    return data as { id: string; path: string };
  }
  const content = (title: string, fileId: string | null, more: object = {}) => ({
    title,
    summary: "TEST",
    date: "2020-01-31",
    category: "",
    tags: ["one", "two"],
    cover: null,
    titleNe: "",
    summaryNe: "",
    fileId,
    ...more,
  });

  beforeAll(async () => {
    item = await call("create_publication", {
      new_kind: "document",
      new_visibility: "public",
      new_slug: "access-test-publishing",
      new_content: { title: "TEST first" },
    });
  });

  test("shows visitors the published version and its files, and never the draft", async () => {
    const [first, second] = [await addPdf(), await addPdf()];
    const [cover, other] = [await addImage(), await addImage()];
    const use = (mediaId: string) => ({ cover: { mediaId, alt: "TEST", decorative: false } });

    await save(content("TEST one", first.id, use(cover.id)));
    expect(await live()).toEqual([]);
    expect(await canSign(visitor, "private-pdfs", first.path)).toBe(false);
    expect(await canSign(visitor, "private-files", cover.path)).toBe(false);

    await publish();
    // The start of that day in Kathmandu.
    expect(await live()).toEqual([
      { title: "TEST one", tags: ["one", "two"], published_at: "2020-01-30T18:15:00+00:00" },
    ]);
    expect(await canSign(visitor, "private-pdfs", first.path)).toBe(true);
    expect(await canSign(visitor, "private-files", cover.path)).toBe(true);

    await save(content("TEST two", second.id, use(other.id)));
    expect(await live()).toMatchObject([{ title: "TEST one" }]);
    expect(await canSign(visitor, "private-pdfs", second.path)).toBe(false);
    expect(await canSign(visitor, "private-files", other.path)).toBe(false);

    await publish();
    expect(await live()).toMatchObject([{ title: "TEST two" }]);
    expect(await canSign(visitor, "private-pdfs", second.path)).toBe(true);
    expect(await canSign(visitor, "private-pdfs", first.path)).toBe(false);
    expect(await canSign(visitor, "private-files", cover.path)).toBe(false);

    await call("unpublish_publication", { target_publication: item });
    expect(await live()).toEqual([]);
    expect(await canSign(visitor, "private-pdfs", second.path)).toBe(false);
    expect(await canSign(visitor, "private-files", other.path)).toBe(false);
  });

  test("an article opens with the images in its text, and with a PDF only if it has one", async () => {
    const article = await call("create_publication", {
      new_kind: "article",
      new_visibility: "public",
      new_slug: "access-test-article",
      new_content: { title: "TEST article" },
    });
    const pdf = await addPdf(article);
    const [inText, inNepali] = [await addImage(), await addImage()];
    const text = (mediaId: string) => ({
      type: "doc",
      content: [
        {
          type: "blockquote",
          content: [{ type: "image", attrs: { mediaId, alt: "TEST", decorative: false } }],
        },
      ],
    });
    const publishWith = async (fileId: string | null) => {
      const [newestOne] = queryRows<{ id: string }>(`
        select id from public.revisions where publication_id = ${lit(article)}
        order by number desc limit 1
      `);
      const opened_revision = await call("save_publication_draft", {
        target_publication: article,
        opened_revision: newestOne?.id,
        new_content: content("TEST article", fileId, {
          body: text(inText.id),
          bodyNe: text(inNepali.id),
        }),
      });
      await call("publish_publication", { target_publication: article, opened_revision });
    };
    const opens = () =>
      Promise.all([
        canSign(visitor, "private-pdfs", pdf.path),
        canSign(visitor, "private-files", inText.path),
        canSign(visitor, "private-files", inNepali.path),
      ]);

    expect(await opens()).toEqual([false, false, false]);
    await publishWith(null);
    expect(await opens()).toEqual([false, true, true]);
    await publishWith(pdf.id);
    expect(await opens()).toEqual([true, true, true]);
    // The PDF follows the article: once it is exclusive, both are closed.
    runSql(`update public.publications set visibility = 'investors' where id = ${lit(article)};`);
    expect(await opens()).toEqual([false, false, false]);
  });

  test("a later date hides the item and its files", async () => {
    const pdf = await addPdf();
    await save(content("TEST later", pdf.id, { date: "2999-01-31" }));
    await publish();
    expect(await live()).toEqual([]);
    expect(await canSign(visitor, "private-pdfs", pdf.path)).toBe(false);
  });

  test("refuses the PDF of another item", async () => {
    const pdf = await addPdf(items.selected);
    await save(content("TEST stolen", pdf.id));
    const { error } = await asOwner.rpc("publish_publication", {
      target_publication: item,
      opened_revision: newest(),
    });
    expect(error?.code).toBe(brokenRule);
  });

  test("refuses to save or publish over a newer version", async () => {
    const opened = newest();
    await save(content("TEST newer", null));
    await expect(save(content("TEST older", null), opened)).rejects.toMatchObject({
      code: savedElsewhere,
    });
    await expect(publish(opened)).rejects.toMatchObject({ code: savedElsewhere });
  });

  test("keeps the latest 30 versions, and every published one", async () => {
    const published = versions().filter((version) => version.published);
    expect(published.length).toBeGreaterThan(0);
    for (let count = 0; count < 31; count++) await save(content(`TEST ${count}`, null));
    const left = versions();
    expect(left.filter((version) => version.published)).toEqual(published);
    const last = left.at(-1)?.number ?? 0;
    expect(left.filter(({ number }) => number > last - 30)).toHaveLength(30);
    expect(left).toHaveLength(30 + published.length);
  });

  test("refuses used and badly formed addresses, and unknown items", async () => {
    const move = (target: string, slug: string) =>
      asOwner.rpc("set_publication_address", { target_publication: target, new_slug: slug });
    expect((await move(item, "access-test-public")).error?.code).toBe(taken);
    for (const slug of ["Two Words", "a/b", "", "a".repeat(81)]) {
      expect((await move(item, slug)).error?.code, slug).toBe(brokenRule);
    }
    expect((await move(randomUUID(), "access-test-none")).error?.code).toBe(noSuchItem);
  });

  test("deleting an item closes its files, and leaves them for the clean-up", async () => {
    const pdf = await addPdf();
    const { data } = await asOwner.from("publications").delete().eq("id", item).select("id");
    expect(data).toEqual([{ id: item }]);
    expect(versions()).toEqual([]);
    expect(
      queryRows(`select publication_id from public.pdf_files where id = ${lit(pdf.id)}`),
    ).toEqual([{ publication_id: null }]);
    expect(await canSign(visitor, "private-pdfs", pdf.path)).toBe(false);
  });
});

describe("the storage of PDFs", () => {
  test("takes PDFs only, by a signed address for one new file", async () => {
    const bucket = asOwner.storage.from("private-pdfs");
    const wrong = await bucket.upload(`${randomUUID()}.pdf`, "<html>", { contentType: "text/html" });
    expect(wrong.error).not.toBeNull();

    const path = `${randomUUID()}.pdf`;
    const place = await bucket.createSignedUploadUrl(path);
    expect(place.error).toBeNull();
    noteFile("private-pdfs", path);
    const send = async () => {
      const body = new FormData();
      body.append("", new File([new Uint8Array(samplePdf())], "x.pdf", { type: "application/pdf" }));
      const init = { method: "PUT", headers: { "x-upsert": "false" }, body };
      return (await fetch(String(place.data?.signedUrl), init)).ok;
    };
    expect(await send()).toBe(true);
    stored["private-pdfs"].push(path);
    expect(await send()).toBe(false);
  });

  test("counts the space of all files", async () => {
    const { data, error } = await asOwner.rpc("storage_used");
    expect(error).toBeNull();
    expect(data).toBeGreaterThanOrEqual(itemNames.length * (samplePdf().length + png.length));
  });

  // Why /files sends a PDF as a download. A browser that shows a PDF asks for more
  // pieces later, and each piece needs a link that still works.
  test("a slow download outlives its link, and later pieces do not", async () => {
    // Larger than what the connection holds by itself, so that it is still being sent.
    const large = samplePdf("TEST large", 30_000_000);
    const path = await put("private-pdfs", large);
    const name = "TEST नेपाल (1).pdf";
    const signed = await asOwner.storage
      .from("private-pdfs")
      .createSignedUrl(path, 3, { download: name });
    const link = String(signed.data?.signedUrl);
    const piece = () => fetch(link, { headers: { Range: "bytes=0-99" } });
    expect((await piece()).status).toBe(206);

    const download = await fetch(link);
    expect(download.status).toBe(200);
    expect(download.headers.get("content-disposition")).toMatch(/^attachment;/);
    expect(download.headers.get("content-disposition")).toContain(
      `filename*=UTF-8''${encodeURIComponent(name).replace("(", "%28").replace(")", "%29")}`,
    );
    const reader = download.body?.getReader();
    let received = (await reader?.read())?.value?.length ?? 0;
    await new Promise((done) => setTimeout(done, 5000));
    expect((await piece()).ok).toBe(false);
    for (;;) {
      const next = await reader?.read();
      if (!next || next.done) break;
      received += next.value.length;
    }
    expect(received).toBe(large.length);
  });
});
