import { afterAll, beforeAll, expect, test } from "vitest";
import { lit, randomPassword, runSql } from "../../scripts/local-supabase.mts";
import {
  admin,
  createItems,
  createPerson,
  itemNames,
  listTitles,
  type Person,
  removeTestData,
  signIn,
  signInWithAuthenticator,
  titlesOf,
} from "./fixtures";

// Every check uses the token from before the change, as an open browser would.
const publicOnly = titlesOf(["public"]);
const withGrant = titlesOf(["public", "investors", "selected"]);
const withoutGrant = titlesOf(["public", "investors"]);

let investor: Person;

function grantTo(person: Person): void {
  runSql(`
    insert into public.publication_access (publication_id, investor_id)
    select id, ${lit(person.id)} from public.publications
    where slug like 'access-test-%' and visibility = 'selected'
    on conflict do nothing;
  `);
}

function setSessionAge(person: Person, age: string): void {
  runSql(`
    update auth.sessions set created_at = now() - interval ${lit(age)}
    where user_id = ${lit(person.id)};
  `);
}

async function updateProfile(person: Person, change: Record<string, unknown>): Promise<void> {
  const { error } = await admin.from("profiles").update(change).eq("id", person.id);
  if (error) throw error;
}

beforeAll(async () => {
  removeTestData();
  investor = await createPerson("investor");
  createItems(investor);
});

afterAll(removeTestData);

test("disabling an account cuts an open session at once", async () => {
  const person = await createPerson("investor");
  grantTo(person);
  const { reader } = await signIn(person);
  expect(await listTitles(reader)).toEqual(withGrant);

  await updateProfile(person, { status: "disabled" });
  expect(await listTitles(reader)).toEqual(publicOnly);
});

test("removing a grant cuts an open session at once", async () => {
  const person = await createPerson("investor");
  grantTo(person);
  const { reader } = await signIn(person);
  expect(await listTitles(reader)).toEqual(withGrant);

  runSql(`delete from public.publication_access where investor_id = ${lit(person.id)};`);
  expect(await listTitles(reader)).toEqual(withoutGrant);
});

test("a new password cuts the old session, for good", async () => {
  const person = await createPerson("investor");
  grantTo(person);
  const old = await signIn(person);
  const bystander = await signIn(investor);
  expect(await listTitles(old.reader)).toEqual(withGrant);

  // What "Issue new password" will do.
  const temporary = randomPassword();
  const issued = await admin.auth.admin.updateUserById(person.id, { password: temporary });
  expect(issued.error).toBeNull();
  await updateProfile(person, { must_change_password: true });
  const ended = await admin.rpc("end_sessions", { user_id: person.id });
  expect(ended.error).toBeNull();
  expect(await listTitles(old.reader)).toEqual(publicOnly);
  expect((await old.client.auth.refreshSession()).error).not.toBeNull();

  // The investor signs in with it and sets their own.
  const next = await signIn({ ...person, password: temporary });
  expect(await listTitles(next.reader)).toEqual(publicOnly);
  const changed = await next.client.auth.updateUser({
    password: randomPassword(),
    current_password: temporary,
  });
  expect(changed.error).toBeNull();
  await updateProfile(person, { must_change_password: false });

  expect(await listTitles(next.reader)).toEqual(withGrant);
  // The old token has not expired, but its session is gone.
  expect(await listTitles(old.reader)).toEqual(publicOnly);
  // Nobody else was signed out.
  expect(await listTitles(bystander.reader)).toEqual(withGrant);
});

test("an investor's session lasts 7 days", async () => {
  const { reader } = await signIn(investor);
  setSessionAge(investor, "6 days 23 hours");
  expect(await listTitles(reader)).toEqual(withGrant);
  setSessionAge(investor, "7 days 1 minute");
  expect(await listTitles(reader)).toEqual(publicOnly);
  expect((await reader.from("profiles").select("id")).data).toEqual([]);
});

test("the owner's session lasts 12 hours", async () => {
  const owner = await createPerson("owner");
  const { reader } = await signInWithAuthenticator(owner);
  setSessionAge(owner, "11 hours 59 minutes");
  expect(await listTitles(reader)).toEqual(titlesOf(itemNames));
  setSessionAge(owner, "12 hours 1 minute");
  expect(await listTitles(reader)).toEqual(publicOnly);
  expect((await reader.from("profiles").select("id")).data).toEqual([]);
});

test("an owner on a temporary password is not yet the owner", async () => {
  const owner = await createPerson("owner");
  const { reader } = await signInWithAuthenticator(owner);
  await updateProfile(owner, { must_change_password: true });
  expect(await listTitles(reader)).toEqual(publicOnly);
});
