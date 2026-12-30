import { afterAll, beforeAll, expect, test } from "vitest";
import { changeProfile, lit, randomPassword, runSql } from "../../scripts/local-supabase.mts";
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

async function updateProfile(
  person: Person,
  change: { status?: string; must_change_password?: boolean },
): Promise<void> {
  changeProfile(person.id, change);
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

const staff = ["superadmin", "owner", "employee"] as const;

test.each(staff)("a session of the %s lasts 12 hours", async (role) => {
  const person = await createPerson(role);
  const { reader } = await signInWithAuthenticator(person);
  setSessionAge(person, "11 hours 59 minutes");
  expect(await listTitles(reader)).toEqual(titlesOf(itemNames));
  setSessionAge(person, "12 hours 1 minute");
  expect(await listTitles(reader)).toEqual(publicOnly);
  expect((await reader.from("profiles").select("id")).data).toEqual([]);
});

test.each(staff)("%s on a temporary password is not staff yet", async (role) => {
  const person = await createPerson(role);
  const { reader } = await signInWithAuthenticator(person);
  await updateProfile(person, { must_change_password: true });
  expect(await listTitles(reader)).toEqual(publicOnly);
});

test.each(staff)("disabling the %s cuts an open session at once", async (role) => {
  const person = await createPerson(role);
  const { reader } = await signInWithAuthenticator(person);
  expect(await listTitles(reader)).toEqual(titlesOf(itemNames));
  await updateProfile(person, { status: "disabled" });
  expect(await listTitles(reader)).toEqual(publicOnly);
});

test("changing your own password ends the other sessions and spares this one", async () => {
  const person = await createPerson("investor");
  grantTo(person);
  const here = await signIn(person);
  const elsewhere = await signIn(person);
  expect(await listTitles(elsewhere.reader)).toEqual(withGrant);

  // What changeOwnPassword() does.
  const changed = await here.client.auth.updateUser({
    password: randomPassword(),
    current_password: person.password,
  });
  expect(changed.error).toBeNull();
  expect((await here.client.auth.signOut({ scope: "others" })).error).toBeNull();

  expect(await listTitles(here.reader)).toEqual(withGrant);
  expect((await here.client.auth.refreshSession()).error).toBeNull();
  expect(await listTitles(elsewhere.reader)).toEqual(publicOnly);
  expect((await elsewhere.client.auth.refreshSession()).error).not.toBeNull();
});

test("the owner keeps the authenticator step after changing their password", async () => {
  const owner = await createPerson("owner");
  const here = await signInWithAuthenticator(owner);
  const changed = await here.client.auth.updateUser({
    password: randomPassword(),
    current_password: owner.password,
  });
  expect(changed.error).toBeNull();
  expect((await here.client.auth.signOut({ scope: "others" })).error).toBeNull();

  expect(await listTitles(here.reader)).toEqual(titlesOf(itemNames));
  // A refreshed token must still say that the code was passed.
  const refreshed = await here.client.auth.refreshSession();
  expect(refreshed.error).toBeNull();
  const claims = await here.client.auth.getClaims();
  expect(claims.data?.claims.aal).toBe("aal2");
});

test("logging out deletes the session, so the old token reads nothing exclusive", async () => {
  const person = await createPerson("investor");
  grantTo(person);
  const leaving = await signIn(person);
  const staying = await signIn(person);
  expect(await listTitles(leaving.reader)).toEqual(withGrant);

  // What deleteCurrentSession() does.
  const { error } = await leaving.client.auth.admin.signOut(leaving.token, "local");
  expect(error).toBeNull();

  expect(await listTitles(leaving.reader)).toEqual(publicOnly);
  expect((await leaving.reader.from("profiles").select("id")).data).toEqual([]);
  expect(await listTitles(staying.reader)).toEqual(withGrant);
});

test("a session that has not passed the code can neither add nor remove an authenticator", async () => {
  const owner = await createPerson("owner");
  await signInWithAuthenticator(owner);
  const { client } = await signIn(owner);
  const listed = await client.auth.mfa.listFactors();
  const factorId = listed.data?.totp[0]?.id ?? "";
  expect(factorId).not.toBe("");

  const added = await client.auth.mfa.enroll({ factorType: "totp", friendlyName: "Another" });
  expect(added.error?.code).toBe("insufficient_aal");
  const removed = await client.auth.mfa.unenroll({ factorId });
  expect(removed.error?.code).toBe("insufficient_aal");
});
