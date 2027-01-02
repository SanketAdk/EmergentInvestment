import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { changeProfile, lit, queryRows, runSql, visitorClient } from "../../scripts/local-supabase.mts";
import {
  admin,
  type Client,
  createItems,
  createPerson,
  type ItemName,
  itemNames,
  type Person,
  removeTestData,
  signIn,
  signInWithAuthenticator,
} from "./fixtures";

/* Passwords of exclusive PDFs, and the copies that investors get. */

const refused = "42501";
const noSuchItem = "EI404";
const needsCode = "EI401";
const noPassword = "EI428";
const tooLarge = "EI413";
const oneAtATime = "EI423";
const tooMany = "EI429";
const brokenRule = "23514";

/** In the form that the server makes. Nothing real is in it. */
const sealed = (letter: string) =>
  `v1.${letter.repeat(16)}.${letter.repeat(26)}.${letter.repeat(22)}`;

// Who gets a copy of which item. A public PDF has no copies: everyone gets the file itself.
const copies = {
  visitor: [],
  "investor with a grant": ["investors", "selected"],
  "investor without a grant": ["investors"],
  "disabled investor": [],
  "investor on a temporary password": [],
  "superadmin without the code": [],
  superadmin: [],
  "owner without the code": [],
  owner: [],
  "employee without the code": [],
  employee: [],
} satisfies Record<string, readonly ItemName[]>;
type Who = keyof typeof copies;
const everyone = Object.keys(copies) as Who[];
const staff: readonly Who[] = ["superadmin", "owner", "employee"];
const notStaff = everyone.filter((who) => !staff.includes(who));

const clients = {} as Record<Who, Client>;
const people = {} as Record<"granted" | "notGranted" | "employee", Person>;
let items: Record<ItemName, string>;

const forget = () => runSql("delete from private.pdf_copies where investor_name = 'Test Person';");
/** As if the last code of everybody in these tests had been passed so long ago. */
const ageCodes = (time: string) =>
  runSql(`
    update auth.mfa_amr_claims c set updated_at = now() - interval ${lit(time)}
    from auth.sessions s join auth.users u on u.id = s.user_id
    where s.id = c.session_id and c.authentication_method = 'totp'
      and u.raw_app_meta_data ? 'access_test';
  `);
const start = (who: Who, name: ItemName) => clients[who].rpc("start_pdf_copy", { item: items[name] });
const take = async (copy: unknown) => (await admin.rpc("take_pdf_copy", { copy })).data as unknown[];

beforeAll(async () => {
  removeTestData();
  people.granted = await createPerson("investor");
  people.notGranted = await createPerson("investor");
  const disabled = await createPerson("investor");
  const temporary = await createPerson("investor", { mustChange: true });
  items = createItems(people.granted);
  for (const name of itemNames) {
    const path = `${randomUUID()}.pdf`;
    // No file is needed: these tests stop where the server would fetch it.
    runSql(`
      insert into public.pdf_files (publication_id, path, name, size_bytes)
      values (${lit(items[name])}, ${lit(path)}, 'TEST.pdf', 1000);
      update public.publications set file_path = ${lit(path)} where id = ${lit(items[name])};
      insert into private.pdf_passwords (publication_id, sealed)
      select id, ${lit(sealed("a"))} from public.publications
      where id = ${lit(items[name])} and visibility <> 'public';
    `);
  }
  clients.visitor = visitorClient();
  clients["investor with a grant"] = (await signIn(people.granted)).reader;
  clients["investor without a grant"] = (await signIn(people.notGranted)).reader;
  clients["disabled investor"] = (await signIn(disabled)).reader;
  clients["investor on a temporary password"] = (await signIn(temporary)).reader;
  for (const role of ["superadmin", "owner", "employee"] as const) {
    const person = await createPerson(role);
    if (role === "employee") people.employee = person;
    clients[role] = (await signInWithAuthenticator(person)).reader;
    clients[`${role} without the code`] = (await signIn(person)).reader;
  }
  changeProfile(disabled.id, { status: "disabled" });
});
afterAll(removeTestData);

describe.each(everyone)("%s", (who) => {
  test("starts a copy of exactly the exclusive items they may read", async () => {
    const may: readonly ItemName[] = copies[who];
    for (const name of itemNames) {
      forget();
      const { data, error } = await start(who, name);
      if (may.includes(name)) expect(data, name).toMatch(/^[0-9a-f-]{36}$/);
      else expect([refused, noSuchItem], `${who}, ${name}`).toContain(error?.code);
    }
    expect((await clients[who].rpc("start_pdf_copy", { item: randomUUID() })).error).not.toBeNull();
  });

  test("never gets the file or the password of a copy, and reads no list of copies", async () => {
    forget();
    const { data: copy } = await start("investor with a grant", "selected");
    expect((await clients[who].rpc("take_pdf_copy", { copy })).error?.code).toBe(refused);
    expect((await clients[who].rpc("finish_pdf_copy", { copy, worked: true })).error?.code).toBe(refused);
    for (const table of ["pdf_copies", "pdf_passwords"]) {
      expect((await clients[who].from(table).select("*")).error).not.toBeNull();
      // The schema itself cannot be asked for either.
      expect((await clients[who].schema("private" as never).from(table).select("*")).error).not.toBeNull();
    }
    // The step behind start_pdf_copy() trusts its caller, so nobody may reach it.
    const hidden = clients[who].schema("private" as never) as unknown as Client;
    expect((await hidden.rpc("begin_pdf_copy", { item: items.selected })).error).not.toBeNull();
  });
});

describe.each(notStaff)("%s", (who) => {
  test("can do nothing with passwords, and look up no copy", async () => {
    const item = items.selected;
    const answers = await Promise.all([
      clients[who].rpc("read_pdf_password", { item, purpose: "shown" }),
      clients[who].rpc("create_pdf_password", { item, new_sealed: sealed("b") }),
      clients[who].rpc("change_pdf_password", { item, new_sealed: sealed("b") }),
      clients[who].rpc("has_pdf_password", { item }),
      clients[who].rpc("find_pdf_copy", { copy_number: "2222-2222" }),
    ]);
    for (const { data, error } of answers) {
      expect(error?.code).toBe(refused);
      expect(data).toBeNull();
    }
    expect(queryRows(`select sealed from private.pdf_passwords where publication_id = ${lit(item)}`))
      .toEqual([{ sealed: sealed("a") }]);
  });
});

describe.each(staff)("%s", (who) => {
  const item = () => items.selected;
  const read = (purpose: string) => clients[who].rpc("read_pdf_password", { item: item(), purpose });
  const change = (text: string) =>
    clients[who].rpc("change_pdf_password", { item: item(), new_sealed: text });

  test("reads and changes a password only within ten minutes of a code", async () => {
    ageCodes("0 minutes");
    expect((await read("shown")).data).toBe(sealed("a"));
    expect((await change(sealed("a"))).error).toBeNull();
    ageCodes("9 minutes 50 seconds");
    expect((await read("copied")).error).toBeNull();
    ageCodes("10 minutes 1 second");
    expect((await read("shown")).error?.code).toBe(needsCode);
    expect((await read("copied")).data).toBeNull();
    expect((await change(sealed("c"))).error?.code).toBe(needsCode);
    ageCodes("0 minutes");
    expect((await read("shown")).data).toBe(sealed("a"));
  });

  test("leaves an entry each time, without the password", async () => {
    ageCodes("0 minutes");
    runSql(`delete from public.activity_log where target_id = ${lit(item())};`);
    await read("shown");
    await read("copied");
    await change(sealed("a"));
    const rows = queryRows<{ action: string; actor_role: string }>(
      `select * from public.activity_log where target_id = ${lit(item())} order by id`,
    );
    expect(rows.map(({ action, actor_role }) => [action, actor_role])).toEqual([
      ["research.pdf-password-shown", who],
      ["research.pdf-password-copied", who],
      ["research.pdf-password-changed", who],
    ]);
    expect(JSON.stringify(rows)).not.toContain("v1.");
  });

  test("finds a copy by its number", async () => {
    forget();
    await start("investor with a grant", "selected");
    const [copy] = queryRows<{ number: string }>(
      "select number from private.pdf_copies where investor_name = 'Test Person'",
    );
    const { data, error } = await clients[who].rpc("find_pdf_copy", { copy_number: copy?.number });
    expect(error).toBeNull();
    expect(data).toMatchObject([
      { title: "TEST selected", investor_id: people.granted.id, status: "started", account_exists: true },
    ]);
    // Neither the place of the file nor the password.
    expect(Object.keys((data as object[])[0] ?? {})).not.toContain("file_path");
    expect((await clients[who].rpc("find_pdf_copy", { copy_number: "2222-2222" })).data).toEqual([]);
  });
});

describe("the password of a PDF", () => {
  const create = (name: ItemName, text = sealed("b")) =>
    clients.owner.rpc("create_pdf_password", { item: items[name], new_sealed: text });

  test("is made once, and never for a public item", async () => {
    expect((await create("selected")).data).toBe(false);
    expect((await create("public")).error?.code).toBe(noSuchItem);
    expect((await clients.owner.rpc("has_pdf_password", { item: items.selected })).data).toBe(true);
  });

  test("is never stored readable, or in any other form", async () => {
    ageCodes("0 minutes");
    for (const wrong of ["abcd-efgh-2345-6789", "", `${sealed("a")} `, sealed("a").replace("v1", "v2")]) {
      const change = { item: items.selected, new_sealed: wrong };
      expect((await clients.owner.rpc("change_pdf_password", change)).error?.code).toBe(brokenRule);
    }
  });

  test("goes when the item becomes public", () => {
    const has = () =>
      queryRows(`select 1 from private.pdf_passwords where publication_id = ${lit(items["draft-selected"])}`).length;
    expect(has()).toBe(1);
    runSql(`update public.publications set visibility = 'investors' where id = ${lit(items["draft-selected"])};`);
    expect(has()).toBe(1);
    runSql(`update public.publications set visibility = 'public' where id = ${lit(items["draft-selected"])};`);
    expect(has()).toBe(0);
    runSql(`update public.publications set visibility = 'selected' where id = ${lit(items["draft-selected"])};`);
  });
});

describe("a copy", () => {
  const investor: Who = "investor with a grant";
  beforeEach(forget);
  /** As if what the investor has asked for so far had been that long ago. */
  const age = (time: string) =>
    runSql(`update private.pdf_copies set started_at = started_at - interval ${lit(time)}
      where investor_name = 'Test Person';`);
  const pastCopies = (count: number, time: string) =>
    runSql(`
      insert into private.pdf_copies
        (number, publication_id, title, investor_id, investor_name, file_path, status, started_at)
      select private.new_copy_number(), ${lit(items.selected)}, 'TEST', ${lit(people.granted.id)},
        'Test Person', 'x', 'ready', now() - interval ${lit(time)}
      from generate_series(1, ${count});
    `);

  test("gives the server the file and the password once, and only within a minute", async () => {
    const { data: copy } = await start(investor, "selected");
    const taken = await take(copy);
    expect(taken).toMatchObject([
      { publication_id: items.selected, investor_name: "Test Person", sealed: sealed("a"), size_bytes: 1000 },
    ]);
    expect(await take(copy)).toEqual([]);
    expect(await take(randomUUID())).toEqual([]);

    forget();
    const { data: late } = await start(investor, "selected");
    age("61 seconds");
    expect(await take(late)).toEqual([]);
  });

  test("is not ready before its file was taken, and its end is final", async () => {
    const finish = async (copy: unknown, worked: boolean) =>
      (await admin.rpc("finish_pdf_copy", { copy, worked })).data;
    const { data: copy } = await start(investor, "selected");
    expect(await finish(copy, true)).toBe(false);
    await take(copy);
    expect(await finish(copy, true)).toBe(true);
    expect(await finish(copy, false)).toBe(false);
    expect(await take(copy)).toEqual([]);
  });

  test("is made one at a time for each investor, also with requests at the same moment", async () => {
    const answers = await Promise.all(Array.from({ length: 6 }, () => start(investor, "selected")));
    expect(answers.filter(({ data }) => data)).toHaveLength(1);
    expect(answers.filter(({ error }) => error?.code === oneAtATime)).toHaveLength(5);
    // Somebody else does not wait for it.
    expect((await start("investor without a grant", "investors")).data).toBeTruthy();
    // One that never finished does not block for ever.
    age("61 seconds");
    expect((await start(investor, "selected")).data).toBeTruthy();
  });

  test("stops at ten in an hour and thirty in a day", async () => {
    pastCopies(9, "10 minutes");
    expect((await start(investor, "selected")).error).toBeNull();
    age("2 minutes");
    expect((await start(investor, "selected")).error?.code).toBe(tooMany);
    forget();
    pastCopies(29, "5 hours");
    expect((await start(investor, "selected")).error).toBeNull();
    age("2 minutes");
    expect((await start(investor, "selected")).error?.code).toBe(tooMany);
    age("20 hours");
    expect((await start(investor, "selected")).error).toBeNull();
  });

  test("is refused when the PDF has no password, and when access was taken away", async () => {
    runSql(`delete from private.pdf_passwords where publication_id = ${lit(items.investors)};`);
    expect((await start(investor, "investors")).error?.code).toBe(noPassword);
    runSql(`insert into private.pdf_passwords (publication_id, sealed)
      values (${lit(items.investors)}, ${lit(sealed("a"))});`);
    const row = { publication_id: items.selected, investor_id: people.granted.id };
    await clients.owner.from("publication_access").delete().match(row);
    expect((await start(investor, "selected")).error?.code).toBe(noSuchItem);
    await clients.owner.from("publication_access").insert(row);
    expect((await start(investor, "selected")).error).toBeNull();
  });

  test("has a number that cannot be misread, and is never used twice", () => {
    const numbers = queryRows<{ n: string }>(
      "select private.new_copy_number() as n from generate_series(1, 2000)",
    ).map(({ n }) => n);
    expect(new Set(numbers).size).toBe(numbers.length);
    for (const number of numbers) expect(number).toMatch(/^[2-9A-HJKMNP-TV-Z]{4}-[2-9A-HJKMNP-TV-Z]{4}$/);
    // Every character turns up at every place.
    for (const place of [0, 1, 2, 3, 5, 6, 7, 8]) {
      expect(new Set(numbers.map((number) => number[place])).size).toBe(30);
    }
  });

  test("keeps its record when the item and the account are deleted, and for 24 months", async () => {
    const reader = await createPerson("investor");
    runSql(`
      insert into public.publications (slug, kind, visibility, status, title, file_path, published_at)
      values ('access-test-copies', 'document', 'investors', 'published', 'TEST copies', 'x.pdf', now())`);
    const [item] = queryRows<{ id: string }>(
      "select id from public.publications where slug = 'access-test-copies'",
    );
    runSql(`insert into private.pdf_passwords (publication_id, sealed)
      values (${lit(item?.id ?? "")}, ${lit(sealed("a"))});`);
    expect((await (await signIn(reader)).reader.rpc("start_pdf_copy", { item: item?.id })).error).toBeNull();
    runSql(`delete from public.publications where id = ${lit(item?.id ?? "")};
      delete from auth.users where id = ${lit(reader.id)};`);
    const left = () =>
      queryRows<{ number: string }>(`select number from private.pdf_copies where investor_id = ${lit(reader.id)}`);
    const { data } = await clients.owner.rpc("find_pdf_copy", { copy_number: left()[0]?.number });
    expect(data).toMatchObject([{ title: "TEST copies", investor_name: "Test Person", account_exists: false }]);

    const cleanUp = () =>
      runSql("update private.housekeeping set last_day = '2000-01-01'; select private.remove_old_records();");
    age("23 months");
    cleanUp();
    expect(left()).toHaveLength(1);
    age("2 months");
    cleanUp();
    expect(left()).toHaveLength(0);
  });
});

describe("publishing an exclusive item with a PDF", () => {
  const call = async (name: string, args: object) => {
    const { data, error } = await clients.employee.rpc(name, args);
    if (error) throw error;
    return data as string;
  };

  test("needs a password and a file of at most 20 MB, and a public one needs neither", async () => {
    const addPdf = async (publication_id: string, size_bytes: number) => {
      const { data, error } = await clients.employee
        .from("pdf_files")
        .insert({ publication_id, path: `${randomUUID()}.pdf`, name: "TEST.pdf", size_bytes })
        .select("id")
        .single();
      if (error) throw error;
      return data.id as string;
    };
    const publish = async (item: string, fileId: string) => {
      const [newest] = queryRows<{ id: string }>(
        `select id from public.revisions where publication_id = ${lit(item)} order by number desc limit 1`,
      );
      const content = {
        title: "TEST copies", summary: "TEST", date: "2020-01-31", category: "", tags: [], cover: null,
        titleNe: "", summaryNe: "", fileId,
      };
      const opened_revision = await call("save_publication_draft", {
        target_publication: item, opened_revision: newest?.id, new_content: content,
      });
      const { error } = await clients.employee.rpc("publish_publication", {
        target_publication: item, opened_revision,
      });
      return error?.code;
    };
    const limit = 20 * 1024 * 1024;
    const make = (visibility: string) =>
      call("create_publication", {
        new_kind: "document", new_visibility: visibility, new_slug: `access-test-copies-${visibility}`,
        new_content: { title: "TEST copies" },
      });

    const exclusive = await make("selected");
    const [fits, large] = [await addPdf(exclusive, limit), await addPdf(exclusive, limit + 1)];
    expect(await publish(exclusive, fits)).toBe(noPassword);
    await call("create_pdf_password", { item: exclusive, new_sealed: sealed("a") });
    expect(await publish(exclusive, large)).toBe(tooLarge);
    expect(await publish(exclusive, fits)).toBeUndefined();

    const open = await make("public");
    expect(await publish(open, await addPdf(open, limit + 1))).toBeUndefined();
    // Made exclusive, it is under the same rules.
    await call("move_publication", { target_publication: open, to_public: false });
    expect(await publish(open, await addPdf(open, 1000))).toBe(noPassword);
  });
});
