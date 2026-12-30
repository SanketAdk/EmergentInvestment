import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { lit, localSupabase, queryRows, runSql, visitorClient } from "../../scripts/local-supabase.mts";
import { createClient } from "@supabase/supabase-js";
import {
  admin,
  type Client,
  createItems,
  createPerson,
  type ItemName,
  type Person,
  removeTestData,
  signIn,
  signInWithAuthenticator,
} from "./fixtures";

/*
 * The record of what staff do. Every change here is sent straight to the database,
 * without our screens, as somebody would who tries to leave no trace.
 */

const refused = "42501";
const nobody = randomUUID();

type Entry = {
  action: string;
  target_label: string | null;
  times: number;
  actor_name: string;
  actor_role: string;
  device: string | null;
};
let employee: Person;
let investor: Person;
let asEmployee: Client;
let asOwner: Client;
let token: string;
let items: Record<ItemName, string>;

const entries = (target: string, actor = employee.id) =>
  queryRows<Entry>(`
    select action, target_label, times, actor_name, actor_role, device from public.activity_log
    where target_id = ${lit(target)} and actor = ${lit(actor)} order by id
  `);
const actions = (target: string) => entries(target).map(({ action }) => action);

async function call(name: string, args: Record<string, unknown>): Promise<string> {
  const { data, error } = await asEmployee.rpc(name, args);
  if (error) throw error;
  return data as string;
}

const latest = (item: string) =>
  queryRows<{ id: string }>(`
    select id from public.revisions where ${lit(item)} in (page_id::text, publication_id::text)
    order by number desc limit 1
  `)[0]?.id;
const pageContent = (title: string) => ({ title, sections: [] });
const itemContent = (title: string) => ({
  title, summary: "", category: "", tags: [], cover: null, titleNe: "", summaryNe: "",
  body: { type: "doc" }, bodyNe: null, fileId: null, date: "2020-01-01",
});

beforeAll(async () => {
  removeTestData();
  employee = await createPerson("employee");
  investor = await createPerson("investor");
  items = createItems(investor);
  ({ reader: asEmployee, token } = await signInWithAuthenticator(employee));
  asOwner = (await signInWithAuthenticator(await createPerson("owner"))).reader;
}, 60_000);
afterAll(removeTestData);

describe("a change that goes around our screens is recorded", () => {
  test("pages, with who made and published them", async () => {
    const page = await call("create_page", { new_slug: "access-test-record", new_title: "TEST record" });
    await call("publish_page", { target_page: page, opened_revision: latest(page) });
    for (const change of [
      { hidden: true }, { hidden: false }, { slug: "access-test-record-2" }, { in_menu: false }, { in_menu: true },
    ]) {
      expect((await asEmployee.from("pages").update(change).eq("id", page)).error).toBeNull();
    }
    await call("unpublish_page", { target_page: page });
    const people = await asOwner.from("item_people").select("*").eq("item_id", page).single();
    expect(people.data).toMatchObject({ created_by: "Test Person", published_by: "Test Person" });
    expect((await asEmployee.from("item_people").select("*")).data).toEqual([]);

    await asEmployee.from("pages").delete().eq("id", page);
    expect(actions(page)).toEqual([
      "page.added", "page.published", "page.hidden", "page.shown", "page.address-changed",
      "page.removed-from-menu", "page.added-to-menu", "page.unpublished", "page.deleted",
    ]);
    expect(entries(page)[0]).toMatchObject({
      target_label: "TEST record", actor_name: "Test Person", actor_role: "employee",
    });
    expect(queryRows(`select 1 from public.item_people where item_id = ${lit(page)}`)).toEqual([]);
  });

  test("research, with one entry for each change of its readers", async () => {
    const item = await call("create_publication", {
      new_kind: "article", new_visibility: "selected", new_slug: "access-test-recorded",
      new_content: itemContent("TEST recorded"),
    });
    await call("publish_publication", { target_publication: item, opened_revision: latest(item) });
    const readers = (opened: string[], everyone: boolean, chosen: string[]) =>
      call("set_publication_readers", {
        target_publication: item, opened_everyone: false, opened_investors: opened,
        new_everyone: everyone, new_investors: chosen,
      });
    const second = (await createPerson("investor")).id;
    await readers([], false, [investor.id, second]);
    // Straight to the table.
    await asEmployee.from("publication_access").delete().eq("publication_id", item).eq("investor_id", second);
    await readers([investor.id], true, []);
    await call("set_publication_address", { target_publication: item, new_slug: "access-test-recorded-2" });
    await call("unpublish_publication", { target_publication: item });
    await call("move_publication", { target_publication: item, to_public: true });
    await asEmployee.from("publications").delete().eq("id", item);
    expect(actions(item)).toEqual([
      "research.added", "research.published",
      ...Array(3).fill("research.readers-changed"),
      "research.address-changed", "research.unpublished", "research.made-public", "research.deleted",
    ]);
  });

  test("saves of a draft in one hour are one entry with a count, for each person", async () => {
    const page = await call("create_page", { new_slug: "access-test-drafts", new_title: "TEST a" });
    const save = (client: Client, title: string) =>
      client.rpc("save_page_draft", {
        target_page: page, opened_revision: latest(page), new_content: pageContent(title),
      });
    for (const title of ["TEST b", "TEST c", "TEST d"]) expect((await save(asEmployee, title)).error).toBeNull();
    const saves = () => entries(page).filter(({ action }) => action === "page.draft-saved");
    // Two entries only if the hour ended just now.
    expect(saves().reduce((sum, { times }) => sum + times, 0)).toBe(3);
    expect(saves().length).toBeLessThanOrEqual(2);
    expect(saves().at(-1)?.target_label).toBe("TEST d");

    expect((await save(asOwner, "TEST e")).error).toBeNull();
    expect(
      queryRows(`select distinct actor from public.activity_log
        where target_id = ${lit(page)} and action = 'page.draft-saved'`),
    ).toHaveLength(2);
    // An hour later it is a new entry.
    runSql(`update public.activity_log set group_key = 'earlier' where target_id = ${lit(page)}
      and action = 'page.draft-saved';`);
    const before = saves().length;
    await save(asEmployee, "TEST f");
    expect(saves()).toHaveLength(before + 1);
  });

  test("images, PDFs, settings and messages, without what is in them", async () => {
    const image = await asEmployee
      .from("media")
      .insert({ path: `${randomUUID()}.png`, alt: "TEST access record", mime_type: "image/png", width: 1, height: 1 })
      .select("id").single();
    const id = image.data?.id as string;
    await asEmployee.from("media").update({ alt: "TEST access again" }).eq("id", id);
    await asEmployee.from("media").update({ visibility: "public" }).eq("id", id);
    await asEmployee.from("media").update({ visibility: "private" }).eq("id", id);
    await asEmployee.from("media").delete().eq("id", id);
    expect(actions(id)).toEqual([
      "image.added", "image.edited", "image.made-public", "image.made-private", "image.deleted",
    ]);

    const file = await asEmployee
      .from("pdf_files")
      .insert({ publication_id: items.public, path: `${randomUUID()}.pdf`, name: "test.pdf", size_bytes: 1 })
      .select("id").single();
    await asEmployee.from("pdf_files").delete().eq("id", file.data?.id);
    expect(actions(file.data?.id as string)).toEqual(["research.pdf-added", "research.pdf-deleted"]);

    // The same value again, so nothing changes on this computer.
    const { data: company } = await asEmployee.from("site_settings").select("value").eq("key", "company").single();
    await asEmployee.from("site_settings").update({ value: company?.value }).eq("key", "company");
    expect(entries("company")).toMatchObject([{ action: "settings.changed", target_label: "Company details" }]);

    runSql(`insert into public.messages (name, email, subject, body)
      values ('TEST secret name', 'test@example.com', 'access-test', 'TEST secret words');`);
    const message = queryRows<{ id: string }>("select id from public.messages where subject = 'access-test'")[0];
    await asEmployee.from("messages").delete().eq("id", message?.id);
    expect(entries(message?.id ?? "")).toMatchObject([
      { action: "message.deleted", target_label: "A message" },
    ]);
  });

  test("accounts, and never a password", async () => {
    const person = await createPerson("investor");
    await call("edit_investor", {
      target: person.id, new_name: "Test Person", new_email: `${randomUUID()}@example.com`, new_phone: null,
    });
    await call("set_account_status", { target: person.id, new_status: "disabled" });
    await call("set_account_status", { target: person.id, new_status: "disabled" });
    await call("set_account_status", { target: person.id, new_status: "active" });
    await call("begin_reset", { target: person.id, remove_authenticators: false });
    await call("record_unfinished_reset", { target: person.id });
    await call("begin_reset", { target: person.id, remove_authenticators: false });
    await call("finish_reset", { target: person.id });
    await call("delete_account", { target: person.id });
    expect(actions(person.id)).toEqual([
      "investor.edited", "investor.disabled", "investor.enabled", "investor.password-issued",
      "investor.reset-unfinished", "investor.password-issued", "investor.deleted",
    ]);
    const all = JSON.stringify(queryRows("select * from public.activity_log"));
    for (const { password } of [person, employee, investor]) expect(all).not.toContain(password);
  });

  test("a refused change leaves no entry", async () => {
    const owner = await createPerson("owner");
    for (const name of ["begin_reset", "record_unfinished_reset", "delete_account"]) {
      const args = name === "begin_reset" ? { remove_authenticators: true } : {};
      expect((await asEmployee.rpc(name, { target: owner.id, ...args })).error?.code).toBe("EI404");
    }
    expect(actions(owner.id)).toEqual([]);
  });
});

test("a change that cannot be recorded does not happen", () => {
  // In a transaction that is undone.
  const attempt = runSql(`
    begin;
    create function pg_temp.fail() returns trigger language plpgsql as $$
      begin raise exception 'no record today'; end; $$;
    create trigger access_test_fail before insert on public.activity_log
      for each row execute function pg_temp.fail();
    select set_config('request.jwt.claims', ${lit(JSON.stringify({ sub: employee.id, role: "authenticated" }))}, true) is null;
    do $$ begin
      begin
        update public.pages set slug = 'access-test-not-moved' where slug = 'home';
        delete from public.publications where slug = 'access-test-public';
        raise notice 'it went through';
      exception when others then
        perform set_config('access_test.result', sqlerrm, true);
      end;
    end $$;
    select 'result ' || current_setting('access_test.result', true)
      || ' ' || (select count(*) from public.publications where slug = 'access-test-public');
    rollback;
  `);
  expect(attempt).toContain("result no record today 1");
});

describe("one's own password and authenticators", () => {
  const own = (client: Client, what: string) => client.rpc("record_own_change", { what });

  test("staff record them under their own name, also before the first authenticator", async () => {
    expect((await own(asEmployee, "password-changed")).error).toBeNull();
    expect(actions(employee.id)).toEqual(["own.password-changed"]);
    expect((await own(asEmployee, "nonsense")).error?.code).toBe("22023");
    const starting = await createPerson("employee", { mustChange: true });
    expect((await own((await signIn(starting)).reader, "password-changed")).error).toBeNull();
    expect(entries(starting.id, starting.id)).toHaveLength(1);
  });

  test("everybody else is refused", async () => {
    const withoutCode = (await signIn(employee)).reader;
    const asInvestor = (await signIn(investor)).reader;
    for (const client of [withoutCode, asInvestor, visitorClient(), admin as Client]) {
      expect((await own(client, "password-changed")).error?.code).toBe(refused);
    }
  });
});

describe("exclusive files that staff open", () => {
  const open = (client: Client, id: string | undefined) => client.rpc("record_file_opened", { opened: id });
  const opened = (item: string) => entries(item).filter(({ action }) => action.startsWith("file."));

  test("a PDF each time, images once a day, public files and unknown ones never", async () => {
    const pdf = await asEmployee
      .from("pdf_files")
      .insert({ publication_id: items.selected, path: `${randomUUID()}.pdf`, name: "test.pdf", size_bytes: 1 })
      .select("id").single();
    const images = await asEmployee
      .from("media")
      .insert([1, 2].map((n) => ({
        path: `${randomUUID()}.png`, alt: `TEST access file ${n}`, mime_type: "image/png", width: 1, height: 1,
        publication_id: items.selected,
      })))
      .select("id");
    for (const id of [items.selected, pdf.data?.id, ...(images.data ?? []).map((row) => row.id as string)]) {
      expect((await open(asEmployee, id)).error).toBeNull();
    }
    expect(opened(items.selected).map(({ action, times }) => [action, times])).toEqual([
      ["file.pdf-opened", 1], ["file.pdf-opened", 1], ["file.images-opened", 2],
    ]);
    for (const id of [items.public, nobody]) expect((await open(asEmployee, id)).error).toBeNull();
    expect(opened(items.public)).toEqual([]);
    expect(opened(nobody)).toEqual([]);
  });

  test("nobody but staff leaves an entry", async () => {
    const count = () => queryRows("select id from public.activity_log").length;
    const before = count();
    await open((await signIn(investor)).reader, items.selected);
    expect((await open(visitorClient(), items.selected)).error?.code).toBe(refused);
    expect(count()).toBe(before);
  });
});

test("the kind of device is kept only in the expected form", async () => {
  const { apiUrl, publishableKey } = localSupabase();
  const seen: (string | null | undefined)[] = [];
  for (const device of ["Firefox on Linux, computer", "9800000000 <b>", ""]) {
    const client = createClient(apiUrl, publishableKey, {
      accessToken: async () => token,
      global: { headers: { "x-staff-device": device } },
    });
    expect((await client.rpc("record_own_change", { what: "change-unfinished" })).error).toBeNull();
    seen.push(entries(employee.id).at(-1)?.device);
  }
  expect(seen).toEqual(["Firefox on Linux, computer", null, null]);
});

test("the terminal is recorded once for a reset, and entries go after 24 months", async () => {
  const owner = await createPerson("owner");
  for (const isSecond of [false, true]) {
    const { error } = await admin.rpc("reset_manager", {
      target: owner.id, remove_authenticators: !isSecond, is_second: isSecond,
    });
    expect(error).toBeNull();
  }
  expect(
    queryRows(`select actor, action from public.activity_log where target_id = ${lit(owner.id)}`),
  ).toEqual([{ actor: null, action: "terminal.authenticator-reset" }]);

  const left = runSql(`
    begin;
    update private.housekeeping set last_day = '2000-01-01';
    insert into public.activity_log (action, last_at) values
      ('access-test-old', now() - interval '24 months 1 day'), ('access-test-new', now() - interval '23 months');
    select private.remove_old_records();
    select 'left ' || string_agg(action, ' ') from public.activity_log
      where action in ('access-test-old', 'access-test-new');
    rollback;
  `);
  expect(left).toContain("left access-test-new");
  expect(left).not.toContain("access-test-old");
});
