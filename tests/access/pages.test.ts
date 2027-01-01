import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { changeProfile, lit, localSupabase, queryRows, runSql, visitorClient } from "../../scripts/local-supabase.mts";
import {
  admin,
  type Client,
  createItems,
  createPerson,
  type Person,
  removeTestData,
  signIn,
  signInWithAuthenticator,
} from "./fixtures";

const refused = "42501"; // permission denied, or a policy said no
const brokenRule = "23514"; // a check in the database failed
const taken = "23505";
const noSuchPage = "EI404";
const savedElsewhere = "EI409";

const live = "access-test-live";
const liveChanged = "access-test-live-changed";
const hidden = "access-test-hidden";
const draft = "access-test-draft";
const takenDown = "access-test-taken-down";
const allPages = [live, liveChanged, hidden, draft, takenDown].sort();

const everyoneElse = [
  "visitor",
  "investor",
  "disabled investor",
  "investor on a temporary password",
  "owner without the authenticator step",
] as const;
type Who = (typeof everyoneElse)[number];

const clients = {} as Record<Who, Client>;
const ids: Record<string, string> = {};
let owner: Person;
let asOwner: Client;
let publicImage: string;
let privateImage: string;

const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);
const files: Record<string, string[]> = { "private-files": [], "public-images": [] };

const content = (title: string) => ({
  title,
  searchTitle: "",
  searchDescription: "",
  sections: [],
});

async function call(name: string, args: Record<string, unknown>): Promise<string> {
  const { data, error } = await asOwner.rpc(name, args);
  if (error) throw error;
  return data as string;
}

const versions = (pageId: string) =>
  queryRows<{ id: string; number: number; title: string; published: boolean }>(`
    select id, number, content ->> 'title' as title, published_at is not null as published
    from public.revisions where page_id = ${lit(pageId)} order by number
  `);
const latest = (pageId: string) => versions(pageId).at(-1)?.id ?? "";
const livePage = (slug: string) =>
  queryRows<{ title: string; status: string }>(
    `select title, status from public.pages where slug = ${lit(slug)}`,
  )[0];

async function newPage(slug: string, title: string): Promise<string> {
  const id = await call("create_page", { new_slug: slug, new_title: title });
  ids[slug] = id;
  return id;
}

const save = (pageId: string, opened: string, title: string) =>
  call("save_page_draft", {
    target_page: pageId,
    opened_revision: opened,
    new_content: content(title),
  });
const publish = (pageId: string) =>
  call("publish_page", { target_page: pageId, opened_revision: latest(pageId) });

async function addImage(name: string): Promise<{ id: string; path: string }> {
  const path = `${randomUUID()}.png`;
  const { data, error } = await asOwner
    .from("media")
    .insert({ path, alt: `TEST access ${name}`, mime_type: "image/png", width: 1, height: 1 })
    .select("id, path, visibility")
    .single();
  if (error) throw error;
  expect(data).toMatchObject({ visibility: "private" });
  return data as { id: string; path: string };
}

beforeAll(async () => {
  removeTestData();
  owner = await createPerson("owner");
  const investor = await createPerson("investor");
  const disabled = await createPerson("investor");
  const temporary = await createPerson("investor", { mustChange: true });

  clients.visitor = visitorClient();
  clients.investor = (await signIn(investor)).reader;
  clients["disabled investor"] = (await signIn(disabled)).reader;
  clients["investor on a temporary password"] = (await signIn(temporary)).reader;
  asOwner = (await signInWithAuthenticator(owner)).reader;
  clients["owner without the authenticator step"] = (await signIn(owner)).reader;
  changeProfile(disabled.id, { status: "disabled" });

  await publish(await newPage(live, "TEST live"));

  const changed = await newPage(liveChanged, "TEST before the change");
  await publish(changed);
  await save(changed, latest(changed), "TEST secret draft");

  await publish(await newPage(hidden, "TEST hidden"));
  const hide = await asOwner.from("pages").update({ hidden: true }).eq("id", ids[hidden]).select("id");
  expect(hide.data).toHaveLength(1);

  await newPage(draft, "TEST never published");

  await publish(await newPage(takenDown, "TEST taken down"));
  await call("unpublish_page", { target_page: ids[takenDown] });

  publicImage = (await addImage("public")).id;
  privateImage = (await addImage("private")).id;
  const shown = await asOwner.from("media").update({ visibility: "public" }).eq("id", publicImage);
  expect(shown.error).toBeNull();
});

afterAll(async () => {
  for (const [bucket, paths] of Object.entries(files)) {
    if (paths.length) await admin.storage.from(bucket).remove(paths);
  }
  removeTestData();
});

describe.each(everyoneElse)("%s", (who) => {
  test("reads live pages only, in their published form", async () => {
    const { data, error } = await clients[who].from("pages").select("slug, title");
    expect(error).toBeNull();
    const mine = (data as { slug: string; title: string }[])
      .filter(({ slug }) => slug.startsWith("access-test-"))
      .sort((a, b) => a.slug.localeCompare(b.slug));
    expect(mine).toEqual([
      { slug: live, title: "TEST live" },
      { slug: liveChanged, title: "TEST before the change" },
    ]);
  });

  test("cannot open the others by id", async () => {
    for (const slug of [hidden, draft, takenDown]) {
      const { data } = await clients[who].from("pages").select("title").eq("id", ids[slug]);
      expect(data, slug).toEqual([]);
    }
  });

  test("reads no saved version, published or not", async () => {
    const { data } = await clients[who].from("revisions").select("id, content");
    expect(data ?? []).toEqual([]);
  });

  test("reads the public image and not the private one", async () => {
    const { data, error } = await clients[who]
      .from("media")
      .select("id")
      .in("id", [publicImage, privateImage]);
    expect(error).toBeNull();
    expect(data).toEqual([{ id: publicImage }]);
  });

  test("cannot change a page", async () => {
    const page = ids[live];
    const calls = [
      clients[who].rpc("create_page", { new_slug: "access-test-x", new_title: "x" }),
      clients[who].rpc("save_page_draft", {
        target_page: page,
        opened_revision: latest(String(page)),
        new_content: content("x"),
      }),
      clients[who].rpc("publish_page", {
        target_page: page,
        opened_revision: latest(String(page)),
      }),
      clients[who].rpc("unpublish_page", { target_page: page }),
    ];
    for (const { error } of await Promise.all(calls)) expect(error?.code).toBe(refused);

    await clients[who].from("pages").update({ hidden: true }).eq("id", page);
    await clients[who].from("pages").update({ in_menu: false }).eq("id", page);
    await clients[who].from("pages").delete().eq("id", page);
    expect(
      queryRows(`select title, status, hidden from public.pages where slug = ${lit(live)}`),
    ).toEqual([{ title: "TEST live", status: "published", hidden: false }]);
    expect(versions(String(page))).toHaveLength(1);
  });

  test("cannot add, show or delete an image", async () => {
    const added = await clients[who].from("media").insert({
      path: `${randomUUID()}.png`,
      alt: "TEST access x",
      mime_type: "image/png",
      width: 1,
      height: 1,
    });
    expect(added.error?.code).toBe(refused);
    await clients[who].from("media").update({ visibility: "public" }).eq("id", privateImage);
    await clients[who].from("media").delete().in("id", [publicImage, privateImage]);
    expect(
      queryRows(`
        select visibility from public.media
        where id in (${lit(publicImage)}, ${lit(privateImage)}) order by visibility
      `),
    ).toEqual([{ visibility: "private" }, { visibility: "public" }]);
  });

  test("cannot change settings, and only an active investor reads the portal's", async () => {
    const { data, error } = await clients[who].from("site_settings").select("key");
    expect(error).toBeNull();
    const keys = (data as { key: string }[]).map(({ key }) => key).sort();
    const open = ["company", "footer", "logo", "menu", "social"];
    expect(keys).toEqual(who === "investor" ? [...open, "portal"].sort() : open);

    const before = queryRows("select key, value from public.site_settings order by key");
    await clients[who].from("site_settings").update({ value: {} }).neq("key", "");
    expect(queryRows("select key, value from public.site_settings order by key")).toEqual(before);
  });
});

describe("the menu", () => {
  const label = "TEST secret label";
  const menuRow = () =>
    queryRows<{ value: object; updated_at: string }>(
      "select value, updated_at from public.site_settings where key = 'menu'",
    )[0];
  /** What the person who runs these tests had in the menu. */
  let before: object | undefined;

  const saveMenu = (client: Client, change: object = {}) =>
    client.rpc("save_menu", {
      opened: menuRow()?.updated_at,
      new_menu: before,
      page_labels: {},
      removed_pages: [],
      ...change,
    });
  const inMenu = (slug: string) =>
    queryRows(`select in_menu, menu_label from public.pages where slug = ${lit(slug)}`)[0];

  beforeAll(() => {
    before = menuRow()?.value;
    expect(before).toBeDefined();
  });
  afterAll(() => {
    if (!before) return;
    const value = lit(JSON.stringify(before));
    runSql(`update public.site_settings set value = ${value} where key = 'menu';`);
  });

  test("the owner saves labels, which nobody else reads for a draft or a hidden page", async () => {
    const labels = Object.fromEntries([live, hidden, draft].map((slug) => [ids[slug], label]));
    const { data, error } = await saveMenu(asOwner, { page_labels: labels });
    expect(error).toBeNull();
    expect(new Date(String(data))).toEqual(new Date(String(menuRow()?.updated_at)));

    for (const who of everyoneElse) {
      const seen = await clients[who].from("pages").select("slug").eq("menu_label", label);
      expect(seen.data, who).toEqual([{ slug: live }]);
      const settings = await clients[who].from("site_settings").select("value").eq("key", "menu");
      expect(settings.data, who).toHaveLength(1);
      expect(JSON.stringify(settings.data), who).not.toContain(label);
    }
  });

  test("nobody else saves it", async () => {
    const row = menuRow();
    const change = { new_menu: {}, page_labels: { [String(ids[live])]: "x" }, removed_pages: [ids[live]] };
    for (const who of everyoneElse) {
      expect((await saveMenu(clients[who], change)).error?.code, who).toBe(refused);
    }
    expect(menuRow()).toEqual(row);
    expect(inMenu(live)).toEqual({ in_menu: true, menu_label: label });
  });

  test("a second tab cannot overwrite it, and a refused save changes nothing", async () => {
    const opened = menuRow()?.updated_at;
    expect((await saveMenu(asOwner, { opened })).error).toBeNull();
    const row = menuRow();
    const labels = { [String(ids[live])]: "TEST late" };
    const late = await saveMenu(asOwner, { opened, new_menu: {}, page_labels: labels });
    expect(late.error?.code).toBe(savedElsewhere);
    // One label is too long, so the menu and the other label are not saved either.
    const long = { ...labels, [String(ids[draft])]: "x".repeat(41) };
    const refusedSave = await saveMenu(asOwner, { new_menu: {}, page_labels: long });
    expect(refusedSave.error?.code).toBe(brokenRule);
    expect(menuRow()).toEqual(row);
    expect(inMenu(live)).toEqual({ in_menu: true, menu_label: label });
  });

  test("removing a link unticks the page and leaves it on the site", async () => {
    const page = String(ids[live]);
    const { error } = await saveMenu(asOwner, { page_labels: { [page]: " " }, removed_pages: [page] });
    expect(error).toBeNull();
    expect(inMenu(live)).toEqual({ in_menu: false, menu_label: null });
    expect(livePage(live)?.status).toBe("published");
    const back = await asOwner.from("pages").update({ in_menu: true }).eq("id", page).select("id");
    expect(back.data).toHaveLength(1);
  });

  test("a new page is ticked unless the owner says no, and the home page never is", async () => {
    const ticked = "access-test-ticked";
    const unticked = "access-test-unticked";
    try {
      await newPage(ticked, "TEST ticked");
      await call("create_page", {
        new_slug: unticked, new_title: "TEST unticked", show_in_menu: false,
      });
      expect(inMenu(ticked)).toEqual({ in_menu: true, menu_label: null });
      expect(inMenu(unticked)).toEqual({ in_menu: false, menu_label: null });
    } finally {
      // Also when something above fails: a later test lists every page.
      runSql(`delete from public.pages where slug in (${lit(ticked)}, ${lit(unticked)});`);
      delete ids[ticked];
    }

    const [home] = queryRows<{ id: string }>("select id from public.pages where slug = 'home'");
    const change = await asOwner.from("pages").update({ in_menu: true }).eq("id", home?.id).select("id");
    expect(change.data).toEqual([]);
    expect((await saveMenu(asOwner, { page_labels: { [String(home?.id)]: "x" } })).error).toBeNull();
    expect(inMenu("home")).toEqual({ in_menu: false, menu_label: null });
    expect(() => runSql("update public.pages set in_menu = true where slug = 'home';")).toThrow();
  });

  test("a label cannot be written past the function", async () => {
    const direct = await asOwner.from("pages").update({ menu_label: "x" }).eq("id", ids[live]);
    expect(direct.error?.code).toBe(refused);
  });
});

describe("the owner", () => {
  test("reads every page, saved version, image and setting", async () => {
    const pages = await asOwner.from("pages").select("slug").like("slug", "access-test-%");
    expect((pages.data as { slug: string }[]).map(({ slug }) => slug).sort()).toEqual(allPages);
    const drafts = await asOwner.from("revisions").select("content").eq("page_id", ids[liveChanged]);
    expect(JSON.stringify(drafts.data)).toContain("TEST secret draft");
    const images = await asOwner.from("media").select("id").in("id", [publicImage, privateImage]);
    expect(images.data).toHaveLength(2);
    expect((await asOwner.from("site_settings").select("key")).data).toHaveLength(6);
  });

  test("cannot write history, live content or an image's visibility directly", async () => {
    const page = ids[live];
    const attempts = [
      asOwner.from("revisions").insert({ page_id: page, number: 99, content: content("x") }),
      asOwner.from("revisions").update({ content: content("x") }).eq("page_id", page),
      asOwner.from("revisions").delete().eq("page_id", page),
      asOwner.from("pages").insert({ slug: "access-test-x", title: "x" }),
      asOwner.from("pages").update({ sections: [] }).eq("id", page),
      asOwner.from("pages").update({ status: "published" }).eq("id", ids[draft]),
      asOwner.from("media").insert({
        path: `${randomUUID()}.png`,
        alt: "TEST access x",
        mime_type: "image/png",
        width: 1,
        height: 1,
        visibility: "public",
      }),
    ];
    for (const { error } of await Promise.all(attempts)) expect(error?.code).toBe(refused);
  });

  test("a save records who made it and leaves the live page alone", async () => {
    const id = await newPage("access-test-save", "TEST first");
    await publish(id);
    await save(id, latest(id), "TEST second");
    expect(livePage("access-test-save")).toEqual({ title: "TEST first", status: "published" });
    expect(versions(id).map(({ number, title, published }) => [number, title, published])).toEqual([
      [1, "TEST first", true],
      [2, "TEST second", false],
    ]);
    expect(
      queryRows(`select distinct saved_by from public.revisions where page_id = ${lit(id)}`),
    ).toEqual([{ saved_by: owner.id }]);
    await publish(id);
    expect(livePage("access-test-save")?.title).toBe("TEST second");
  });

  test("a second tab cannot overwrite or publish what it has not seen", async () => {
    const id = await newPage("access-test-tabs", "TEST opened by both");
    const opened = latest(id);
    await save(id, opened, "TEST tab B");
    const stale = { target_page: id, opened_revision: opened };
    const late = await asOwner.rpc("save_page_draft", { ...stale, new_content: content("TEST tab A") });
    expect(late.error?.code).toBe(savedElsewhere);
    expect((await asOwner.rpc("publish_page", stale)).error?.code).toBe(savedElsewhere);
    expect(versions(id).map(({ title }) => title)).toEqual(["TEST opened by both", "TEST tab B"]);
    expect(livePage("access-test-tabs")?.status).toBe("draft");
  });

  test("of two saves at the same moment, one wins", async () => {
    const id = await newPage("access-test-race", "TEST start");
    const opened = latest(id);
    const results = await Promise.all(
      ["TEST one", "TEST two"].map((title) =>
        asOwner.rpc("save_page_draft", {
          target_page: id,
          opened_revision: opened,
          new_content: content(title),
        }),
      ),
    );
    expect(results.filter(({ error }) => error === null)).toHaveLength(1);
    expect(results.find(({ error }) => error)?.error?.code).toBe(savedElsewhere);
    expect(versions(id)).toHaveLength(2);
  });

  test("the latest 30 versions are kept, and every published one", async () => {
    const id = await newPage("access-test-many", "TEST 1");
    await publish(id);
    let opened = latest(id);
    for (let number = 2; number <= 33; number++) opened = await save(id, opened, `TEST ${number}`);
    expect(versions(id).map(({ number }) => number)).toEqual([
      1,
      ...Array.from({ length: 30 }, (_, index) => index + 4),
    ]);
  });

  test("a page that does not exist, or content that is no page, is refused", async () => {
    const none = { target_page: randomUUID(), opened_revision: randomUUID() };
    const missing = [
      asOwner.rpc("save_page_draft", { ...none, new_content: content("x") }),
      asOwner.rpc("publish_page", none),
      asOwner.rpc("unpublish_page", { target_page: none.target_page }),
    ];
    for (const { error } of await Promise.all(missing)) expect(error?.code).toBe(noSuchPage);

    const page = String(ids[draft]);
    for (const bad of [{}, { title: " ", sections: [] }, { title: "x", sections: {} }]) {
      const { error } = await asOwner.rpc("save_page_draft", {
        target_page: page,
        opened_revision: latest(page),
        new_content: bad,
      });
      expect(error?.code).toBe(brokenRule);
    }
  });

  test("reserved, badly formed and used addresses are refused", async () => {
    const reserved = [
      "admin", "investors", "portal", "login", "files", "research", "insights", "documents", "api", "dev",
    ];
    for (const slug of [...reserved, "Two Words", "a/b", "", "-x"]) {
      const { error } = await asOwner.rpc("create_page", { new_slug: slug, new_title: "x" });
      expect(error?.code, slug).toBe(brokenRule);
    }
    for (const slug of ["home", live]) {
      const { error } = await asOwner.rpc("create_page", { new_slug: slug, new_title: "x" });
      expect(error?.code, slug).toBe(taken);
    }
    const moved = await asOwner.from("pages").update({ slug: "admin" }).eq("id", ids[draft]);
    expect(moved.error?.code).toBe(brokenRule);
  });

  test("the home page cannot be hidden, moved, deleted or unpublished", async () => {
    const [home] = queryRows<{ id: string }>("select id from public.pages where slug = 'home'");
    const id = home?.id;
    expect(id).toBeDefined();
    for (const change of [{ hidden: true }, { slug: "access-test-old-home" }]) {
      const { data } = await asOwner.from("pages").update(change).eq("id", id).select("id");
      expect(data).toEqual([]);
    }
    expect((await asOwner.from("pages").delete().eq("id", id).select("id")).data).toEqual([]);
    const down = await asOwner.rpc("unpublish_page", { target_page: id });
    expect(down.error?.code).toBe(brokenRule);
    // Nor can another page take its place.
    const other = await asOwner.from("pages").update({ slug: "home" }).eq("id", ids[draft]);
    expect(other.error).not.toBeNull();
    expect(
      queryRows("select status, hidden from public.pages where slug = 'home'"),
    ).toEqual([{ status: "published", hidden: false }]);
  });

  test("deleting a page deletes its saved versions", async () => {
    const id = await newPage("access-test-delete", "TEST delete");
    const { data } = await asOwner.from("pages").delete().eq("id", id).select("id");
    expect(data).toEqual([{ id }]);
    expect(versions(id)).toEqual([]);
  });

  test("an image needs a description, unless it is decorative", async () => {
    const image = { mime_type: "image/png", width: 1, height: 1 };
    const without = await asOwner.from("media").insert({ ...image, path: `${randomUUID()}.png` });
    expect(without.error?.code).toBe(brokenRule);
    const odd = await asOwner
      .from("media")
      .insert({ ...image, path: "../x.svg", alt: "TEST access odd" });
    expect(odd.error?.code).toBe(brokenRule);
  });
});

test("nobody else reads the saved versions of research", async () => {
  const investor = await createPerson("investor");
  const items = createItems(investor);
  runSql(`
    insert into public.revisions (publication_id, number, content)
    values (${lit(items.selected)}, 1, '{"title": "TEST secret draft of research"}');
  `);
  const { reader } = await signIn(investor);
  expect((await reader.from("publications").select("id").eq("id", items.selected)).data).toHaveLength(1);
  expect((await reader.from("revisions").select("id")).data).toEqual([]);
});

/**
 * The files in the private bucket that somebody may list: the images of published
 * research that is open to them, whatever is on the site at the moment. Worked out
 * from the tables, and not by asking the rules that are tested here. Nobody here
 * has research opened to them by name.
 */
function mayBeListed(who: Who): string[] {
  const open = who === "investor" ? "'public', 'investors'" : "'public'";
  return queryRows<{ path: string }>(`
    select distinct m.path
    from public.publications p
    join public.media m on m.id = any (p.image_ids)
    join storage.objects o on o.bucket_id = 'private-files' and o.name = m.path
    where p.status = 'published' and p.published_at <= now() and p.visibility in (${open})
  `).map(({ path }) => path).sort();
}

describe("files", () => {
  const image = { contentType: "image/png" };
  let path: string;

  beforeAll(async () => {
    path = `${randomUUID()}.png`;
    const { error } = await asOwner.storage.from("private-files").upload(path, png, image);
    expect(error).toBeNull();
    files["private-files"]?.push(path);
  });

  test.each(everyoneElse)("%s cannot open, sign, list, add or delete one", async (who) => {
    const bucket = clients[who].storage.from("private-files");
    expect((await bucket.download(path)).error).not.toBeNull();
    expect((await bucket.createSignedUrl(path, 60)).error).not.toBeNull();
    const listed = await bucket.list("", { limit: 1000 });
    expect(listed.error).toBeNull();
    const names = (listed.data ?? []).map(({ name }) => name).sort();
    expect(names).not.toContain(path);
    expect(names).toEqual(mayBeListed(who));
    await bucket.remove([path]);
    expect((await asOwner.storage.from("private-files").download(path)).error).toBeNull();

    for (const name of ["private-files", "public-images"]) {
      const target = `${randomUUID()}.png`;
      const other = clients[who].storage.from(name);
      expect((await other.upload(target, png, image)).error, name).not.toBeNull();
      expect((await other.createSignedUploadUrl(target)).error, name).not.toBeNull();
    }
  });

  test("a private file has no public address, and its copy in the public bucket has", async () => {
    const address = (bucket: string) =>
      `${localSupabase().apiUrl}/storage/v1/object/public/${bucket}/${path}`;
    expect((await fetch(address("private-files"))).ok).toBe(false);
    expect((await fetch(address("public-images"))).ok).toBe(false);

    const copied = await asOwner.storage
      .from("private-files")
      .copy(path, path, { destinationBucket: "public-images" });
    expect(copied.error).toBeNull();
    files["public-images"]?.push(path);
    expect((await fetch(address("public-images"))).ok).toBe(true);
    expect((await fetch(address("private-files"))).ok).toBe(false);
  });

  test("the owner gets a link that works, and SVG is refused", async () => {
    const signed = await asOwner.storage.from("private-files").createSignedUrl(path, 60);
    expect(signed.error).toBeNull();
    expect((await fetch(String(signed.data?.signedUrl))).ok).toBe(true);
    const svg = await asOwner.storage
      .from("private-files")
      .upload(`${randomUUID()}.svg`, "<svg/>", { contentType: "image/svg+xml" });
    expect(svg.error).not.toBeNull();
  });
});
