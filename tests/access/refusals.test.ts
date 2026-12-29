import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { lit, queryRows, randomPassword, runSql, visitorClient } from "../../scripts/local-supabase.mts";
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
  titles,
} from "./fixtures";

const refused = "42501"; // permission denied, or a policy said no
const brokenRule = "23514"; // a check in the database failed
const hash = "0".repeat(64);

let investor: Person;
let other: Person;
let owner: Person;
let items: Record<ItemName, string>;
let asInvestor: Client;
let asOwner: Client;
let asOwnerWithoutCode: Client;
let investorAuth: Client;

beforeAll(async () => {
  removeTestData();
  investor = await createPerson("investor");
  other = await createPerson("investor");
  owner = await createPerson("owner");
  items = createItems(other);
  const session = await signIn(investor);
  asInvestor = session.reader;
  investorAuth = session.client;
  asOwner = (await signInWithAuthenticator(owner)).reader;
  asOwnerWithoutCode = (await signIn(owner)).reader;
  const { error } = await admin.from("activity_log").insert({ action: "access-test-seen" });
  if (error) throw error;
});

afterAll(removeTestData);

describe("an investor", () => {
  test("cannot change their own profile", async () => {
    for (const change of [{ role: "owner" }, { status: "active" }, { must_change_password: false }]) {
      const { error } = await asInvestor.from("profiles").update(change).eq("id", investor.id);
      expect(error?.code).toBe(refused);
    }
    expect(queryRows(`select role from public.profiles where id = ${lit(investor.id)}`)).toEqual([
      { role: "investor" },
    ]);
  });

  test("cannot add or delete a profile", async () => {
    const added = await asInvestor
      .from("profiles")
      .insert({ id: investor.id, role: "owner", full_name: "x", email: "x@example.com" });
    expect(added.error?.code).toBe(refused);
    const deleted = await asInvestor.from("profiles").delete().eq("id", other.id);
    expect(deleted.error?.code).toBe(refused);
  });

  test("reads their own profile and no other", async () => {
    const { data } = await asInvestor.from("profiles").select("id");
    expect(data).toEqual([{ id: investor.id }]);
  });

  test("cannot grant themselves access, or see who has it", async () => {
    const { error } = await asInvestor
      .from("publication_access")
      .insert({ publication_id: items.selected, investor_id: investor.id });
    expect(error?.code).toBe(refused);
    expect((await asInvestor.from("publication_access").select("publication_id")).data).toEqual([]);
    await asInvestor.from("publication_access").delete().eq("publication_id", items.selected);
    expect(
      queryRows(
        `select investor_id from public.publication_access where publication_id = ${lit(items.selected)}`,
      ),
    ).toEqual([{ investor_id: other.id }]);
  });

  test("cannot add, edit or delete research", async () => {
    const added = await asInvestor
      .from("publications")
      .insert({ slug: "access-test-added", kind: "article", title: "x" });
    expect(added.error?.code).toBe(refused);
    // These find no row they may change, so nothing happens and nothing is returned.
    const edited = await asInvestor
      .from("publications")
      .update({ title: "changed" })
      .eq("id", items.public)
      .select("id");
    expect(edited.data).toEqual([]);
    const deleted = await asInvestor
      .from("publications")
      .delete()
      .eq("id", items.public)
      .select("id");
    expect(deleted.data).toEqual([]);
    expect(
      queryRows(`select title from public.publications where id = ${lit(items.public)}`),
    ).toEqual([{ title: titles.public }]);
  });

  test("cannot read or write the activity log", async () => {
    expect((await asInvestor.from("activity_log").select("id")).data).toEqual([]);
    const { error } = await asInvestor.from("activity_log").insert({ action: "access-test-x" });
    expect(error?.code).toBe(refused);
  });

  test("cannot change their password without the current one, or to a weak one", async () => {
    const withoutCurrent = await investorAuth.auth.updateUser({ password: randomPassword() });
    expect(withoutCurrent.error).not.toBeNull();
    for (const weak of ["short1", "onlylettersinthis"]) {
      const { error } = await investorAuth.auth.updateUser({
        password: weak,
        current_password: investor.password,
      });
      expect(error?.code).toBe("weak_password");
    }
  });
});

describe("a visitor", () => {
  test("cannot sign up", async () => {
    const { error } = await visitorClient().auth.signUp({
      email: "nobody@example.com",
      password: randomPassword(),
    });
    expect(error?.code).toBe("signup_disabled");
    expect((await visitorClient().auth.signInAnonymously()).error).not.toBeNull();
    expect(
      queryRows("select id from auth.users where email = 'nobody@example.com' or is_anonymous"),
    ).toEqual([]);
  });

  test("cannot read people, grants, the log or saved versions, or add research", async () => {
    const visitor = visitorClient();
    for (const table of ["profiles", "publication_access", "activity_log", "revisions"]) {
      const { error } = await visitor.from(table).select("*");
      expect(error?.code, table).toBe(refused);
    }
    const added = await visitor
      .from("publications")
      .insert({ slug: "access-test-added", kind: "article", title: "x" });
    expect(added.error?.code).toBe(refused);
  });
});

test("nobody but the secret key can call the server-only functions", async () => {
  const callers = {
    visitor: visitorClient(),
    investor: asInvestor,
    owner: asOwner,
  };
  for (const [who, client] of Object.entries(callers)) {
    const calls = [
      client.rpc("end_sessions", { user_id: other.id }),
      client.rpc("begin_login_attempt", { account_hash: hash, ip_hash: hash }),
      client.rpc("clear_login_attempts", { account_hash: hash, ip_hash: hash }),
    ];
    for (const { error } of await Promise.all(calls)) {
      expect(error?.code, who).toBe(refused);
    }
  }
});

test("the owner without the authenticator step reads only their own profile and writes nothing", async () => {
  expect((await asOwnerWithoutCode.from("profiles").select("id")).data).toEqual([{ id: owner.id }]);
  expect((await asOwnerWithoutCode.from("activity_log").select("id")).data).toEqual([]);
  expect((await asOwnerWithoutCode.from("publication_access").select("investor_id")).data).toEqual([]);
  const added = await asOwnerWithoutCode
    .from("publications")
    .insert({ slug: "access-test-added", kind: "article", title: "x" });
  expect(added.error?.code).toBe(refused);
});

describe("the owner", () => {
  test("adds, edits and deletes research, private and draft unless told otherwise", async () => {
    const added = await asOwner
      .from("publications")
      .insert({ slug: "access-test-owner", kind: "article", title: "TEST owner" })
      .select("id, visibility, status")
      .single();
    expect(added.error).toBeNull();
    expect(added.data).toMatchObject({ visibility: "selected", status: "draft" });
    const id = String(added.data?.id);
    expect(
      queryRows(`select created_by from public.publications where id = ${lit(id)}`),
    ).toEqual([{ created_by: owner.id }]);

    const edited = await asOwner
      .from("publications")
      .update({ title: "TEST edited" })
      .eq("id", id)
      .select("title");
    expect(edited.data).toEqual([{ title: "TEST edited" }]);
    const deleted = await asOwner.from("publications").delete().eq("id", id).select("id");
    expect(deleted.data).toEqual([{ id }]);
  });

  test("cannot publish without a date, or a document without a file", async () => {
    const base = { slug: "access-test-broken", title: "x", status: "published" };
    const noDate = await asOwner.from("publications").insert({ ...base, kind: "article" });
    expect(noDate.error?.code).toBe(brokenRule);
    const noFile = await asOwner
      .from("publications")
      .insert({ ...base, kind: "document", published_at: new Date().toISOString() });
    expect(noFile.error?.code).toBe(brokenRule);
  });

  test("gives and removes access, but only for investor accounts", async () => {
    const row = { publication_id: items.selected, investor_id: investor.id };
    expect((await asOwner.from("publication_access").insert(row)).error).toBeNull();
    const removed = await asOwner
      .from("publication_access")
      .delete()
      .match(row)
      .select("investor_id, granted_by");
    expect(removed.data).toEqual([{ investor_id: investor.id, granted_by: owner.id }]);

    const toOwner = await asOwner
      .from("publication_access")
      .insert({ publication_id: items.selected, investor_id: owner.id });
    expect(toOwner.error?.code).toBe(brokenRule);
  });

  test("cannot read or set created_by, or write accounts", async () => {
    expect((await asOwner.from("publications").select("created_by")).error?.code).toBe(refused);
    const set = await asOwner
      .from("publications")
      .update({ created_by: other.id })
      .eq("id", items.public);
    expect(set.error?.code).toBe(refused);
    const account = await asOwner.from("profiles").update({ role: "owner" }).eq("id", other.id);
    expect(account.error?.code).toBe(refused);
  });

  test("adds to the log under their own name only, and cannot change it", async () => {
    const added = await asOwner
      .from("activity_log")
      .insert({ action: "access-test-owner" })
      .select("id, actor")
      .single();
    expect(added.data).toMatchObject({ actor: owner.id });
    const asOther = await asOwner
      .from("activity_log")
      .insert({ action: "access-test-x", actor: other.id });
    expect(asOther.error?.code).toBe(refused);

    for (const client of [asOwner, admin as Client]) {
      const edited = await client.from("activity_log").update({ action: "x" }).eq("id", added.data?.id);
      expect(edited.error?.code).toBe(refused);
      const deleted = await client.from("activity_log").delete().eq("id", added.data?.id);
      expect(deleted.error?.code).toBe(refused);
    }
  });
});

test("the secret key cannot read research, grants, pages, saved versions or images", async () => {
  for (const table of ["pages", "revisions", "media", "site_settings"]) {
    expect((await admin.from(table).select("*")).error?.code, table).toBe(refused);
  }
  expect((await admin.from("publications").select("id")).error?.code).toBe(refused);
  expect((await admin.from("publication_access").select("investor_id")).error?.code).toBe(refused);
});

test("deleting an account keeps its research and its log entries", async () => {
  const leaving = await createPerson("owner");
  runSql(`
    update public.publications set created_by = ${lit(leaving.id)} where id = ${lit(items.public)};
    update public.publication_access set granted_by = ${lit(leaving.id)}
      where publication_id = ${lit(items.selected)};
  `);
  const logged = await admin
    .from("activity_log")
    .insert({ actor: leaving.id, action: "access-test-leaving" });
  expect(logged.error).toBeNull();

  expect((await admin.auth.admin.deleteUser(leaving.id)).error).toBeNull();

  expect(queryRows(`select id from public.profiles where id = ${lit(leaving.id)}`)).toEqual([]);
  expect(
    queryRows(`select title, created_by from public.publications where id = ${lit(items.public)}`),
  ).toEqual([{ title: titles.public, created_by: null }]);
  expect(
    queryRows(
      `select investor_id, granted_by from public.publication_access where publication_id = ${lit(items.selected)}`,
    ),
  ).toEqual([{ investor_id: other.id, granted_by: null }]);
  expect(
    queryRows("select actor from public.activity_log where action = 'access-test-leaving'"),
  ).toEqual([{ actor: leaving.id }]);
});
