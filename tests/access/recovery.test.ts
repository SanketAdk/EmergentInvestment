import { createHash, randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { changeProfile, lit, queryRows, runSql, visitorClient } from "../../scripts/local-supabase.mts";
import { admin, type Client, createPerson, type Person, removeTestData, type Role, signInWithAuthenticator, signIn } from "./fixtures";

/* Who may get a code for a forgotten password, how often, and whose email may change. */

const refused = "42501";
const noSuchAccount = "EI404";
const notProved = "EI401";
const tooMany = "EI429";
const hash = (text: string) => createHash("sha256").update(text).digest("hex");
const key = () => hash(randomUUID());
const staffRoles = ["superadmin", "owner", "employee"] as const;

const clients = {} as Record<Role, Client>;
const people = {} as Record<Role, Person>;
const emailOf = (person: Person) => `${person.id}@example.com`;

const confirm = (person: Person, email = emailOf(person)) =>
  runSql(`
    insert into private.confirmed_emails (account, email) values (${lit(person.id)}, ${lit(email)})
    on conflict (account) do update set email = excluded.email;
  `);
const start = async (person: Person, token = key()) => {
  const { data, error } = await admin.rpc("start_recovery", {
    by_kind: "email", by_value: emailOf(person), token_hash: token,
  });
  if (error) throw error;
  return { token, rows: data as { login_address: string; email: string }[] };
};
const guess = async (token: string) => (await admin.rpc("guess_recovery", { token_hash: token })).data as string | null;
const use = async (token: string) =>
  ((await admin.rpc("use_recovery", { token_hash: token, used_device: "Firefox on Linux, computer" })).data ?? []) as {
    account: string;
  }[];
const finish = async (token: string, worked = true) =>
  (await admin.rpc("finish_recovery", { token_hash: token, worked })).data;

const session = (person: Person) =>
  queryRows<{ id: string }>(`select id from auth.sessions where user_id = ${lit(person.id)} and aal = 'aal2' limit 1`)[0]
    ?.id ?? "";
const prove = (person: Person) => admin.rpc("note_identity_checked", { person: person.id, session: session(person) });
/** As the server does it, once the password and the code are right. */
const change = async (caller: Role, target: string, email: string, code = "TEST") => {
  const id = randomUUID();
  const proved = await prove(people[caller]);
  if (proved.error) throw proved.error;
  const { error } = await clients[caller].rpc("start_email_change", {
    target, new_email: email, change_id: id, code_hash: hash(code),
  });
  return { id, code: error?.code };
};
const end = async (caller: Role, id: string, code = "TEST") =>
  (await clients[caller].rpc("finish_email_change", { change_id: id, code_hash: hash(code) })).data?.[0] as
    | { result: string; old_email: string | null }
    | undefined;
const storedEmail = (id: string) =>
  queryRows<{ email: string | null }>(`select email from public.profiles where id = ${lit(id)}`)[0]?.email;

beforeAll(async () => {
  removeTestData();
  for (const role of [...staffRoles, "investor"] as const) {
    people[role] = await createPerson(role);
    clients[role] = (await (role === "investor" ? signIn(people[role]) : signInWithAuthenticator(people[role]))).reader;
  }
});
beforeEach(() =>
  runSql(`
    delete from private.recoveries where account in (select id from public.profiles where full_name = 'Test Person');
    delete from private.email_changes where started_by in (select id from public.profiles where full_name = 'Test Person');
  `),
);
afterAll(removeTestData);

describe("a code for a forgotten password", () => {
  test.each(staffRoles)("goes to the confirmed email of an active %s", async (role) => {
    confirm(people[role]);
    expect((await start(people[role])).rows).toEqual([
      { login_address: people[role].loginEmail, email: emailOf(people[role]) },
    ]);
  });

  test("never goes to anybody else", async () => {
    const unconfirmed = await createPerson("employee");
    await signInWithAuthenticator(unconfirmed);
    const withoutApp = await createPerson("employee");
    confirm(withoutApp);
    const disabled = await createPerson("employee");
    await signInWithAuthenticator(disabled);
    confirm(disabled);
    changeProfile(disabled.id, { status: "disabled" });
    const moved = await createPerson("employee");
    await signInWithAuthenticator(moved);
    confirm(moved, "test-old-address@example.com");
    confirm(people.investor);
    for (const person of [unconfirmed, withoutApp, disabled, moved, people.investor]) {
      expect((await start(person)).rows).toEqual([]);
    }
    for (const [by_kind, by_value] of [
      ["email", "test-old-address@example.com"], ["email", "nobody@example.com"], ["id", people.owner.id],
      ["phone", "+9770000000"], [null, emailOf(people.owner)],
    ]) {
      const { data } = await admin.rpc("start_recovery", { by_kind, by_value, token_hash: key() });
      expect(data, String(by_kind)).toEqual([]);
    }
    expect(queryRows("select 1 from private.recoveries where email = 'test-old-address@example.com'")).toEqual([]);
  });

  test("stops after 3 in an hour and 10 in a day, and only the newest works", async () => {
    const tokens = [];
    for (let count = 1; count <= 4; count++) {
      const { token, rows } = await start(people.owner);
      expect(rows, String(count)).toHaveLength(count <= 3 ? 1 : 0);
      tokens.push(token);
    }
    expect(await Promise.all(tokens.map(guess))).toEqual([null, null, people.owner.loginEmail, null]);
    runSql(`
      insert into private.recoveries (token_hash, account, email, started_at)
      select encode(sha256(n::text::bytea || ${lit(randomUUID())}::bytea), 'hex'), ${lit(people.owner.id)}, 'x', now() - interval '5 hours'
      from generate_series(1, 7) n;
      update private.recoveries set started_at = now() - interval '2 hours' where account = ${lit(people.owner.id)};
    `);
    expect((await start(people.owner)).rows).toEqual([]);
  });

  test("can be guessed 5 times, also by many at the same moment, and for 10 minutes", async () => {
    const { token } = await start(people.owner);
    const answers = await Promise.all(Array.from({ length: 12 }, () => guess(token)));
    expect(answers.filter(Boolean)).toHaveLength(5);

    const late = await start(people.owner);
    runSql(`update private.recoveries set started_at = now() - interval '10 minutes 1 second' where token_hash = ${lit(late.token)};`);
    expect(await guess(late.token)).toBeNull();
    expect(await use(late.token)).toEqual([]);
  });

  test("works once, ends every session, and is recorded", async () => {
    const person = await createPerson("employee");
    await signInWithAuthenticator(person);
    confirm(person);
    const { token } = await start(person);
    // Not before a guess was counted.
    expect(await use(token)).toEqual([]);
    await guess(token);
    const used = await Promise.all([use(token), use(token), use(token)]);
    expect(used.flat()).toEqual([expect.objectContaining({ account: person.id })]);
    expect(queryRows(`select 1 from auth.sessions where user_id = ${lit(person.id)}`)).toEqual([]);
    expect([await finish(token), await finish(token)]).toEqual([true, false]);
    expect(await guess(token)).toBeNull();
    expect(
      queryRows(`select actor, action, device from public.activity_log where target_id = ${lit(person.id)}`),
    ).toEqual([{ actor: person.id, action: "own.password-reset", device: "Firefox on Linux, computer" }]);
    // The authenticator is never touched.
    expect(queryRows(`select 1 from auth.mfa_factors where user_id = ${lit(person.id)}`)).toHaveLength(1);
  });

  test("ends when the account is disabled, reset, or gets a new password in between", async () => {
    const person = await createPerson("employee");
    await signInWithAuthenticator(person);
    confirm(person);
    const first = await start(person);
    changeProfile(person.id, { status: "disabled" });
    expect(await guess(first.token)).toBeNull();
    changeProfile(person.id, { status: "active" });
    await clients.owner.rpc("begin_reset", { target: person.id, remove_authenticators: false });
    expect(await guess(first.token)).toBeNull();
    const second = await start(person);
    await admin.rpc("password_was_changed", { target: person.id });
    expect(await guess(second.token)).toBeNull();
  });

  test("can be reached by our server only", async () => {
    for (const client of [visitorClient(), ...Object.values(clients)]) {
      const calls = [
        client.rpc("start_recovery", { by_kind: "email", by_value: "x", token_hash: key() }),
        client.rpc("guess_recovery", { token_hash: key() }),
        client.rpc("use_recovery", { token_hash: key(), used_device: "x" }),
        client.rpc("finish_recovery", { token_hash: key(), worked: true }),
        client.rpc("note_identity_checked", { person: people.owner.id, session: randomUUID() }),
      ];
      for (const { error } of await Promise.all(calls)) expect(error?.code).toBe(refused);
    }
  });
});

describe("the email of a staff account", () => {
  const may: Record<(typeof staffRoles)[number], Role[]> = {
    superadmin: ["owner", "employee"],
    owner: ["employee"],
    employee: [],
  };

  test.each(staffRoles)("%s changes their own and those below them, after the code came back", async (caller) => {
    for (const role of [...staffRoles, "investor"] as const) {
      const target = await createPerson(role);
      const before = storedEmail(target.id);
      const next = `new-${target.id}@example.com`;
      const { id, code } = await change(caller, target.id, next);
      expect(code, role).toBe(may[caller].includes(role) ? undefined : noSuchAccount);
      expect(storedEmail(target.id)).toBe(before);
      if (code) continue;
      expect((await end(caller, id, "WRONG"))?.result).toBe("wrong");
      expect(storedEmail(target.id)).toBe(before);
      expect(await end(caller, id)).toMatchObject({ result: "done", old_email: before });
      expect(storedEmail(target.id)).toBe(next);
      expect((await end(caller, id))?.result).toBe("over");
    }
    const own = await change(caller, people[caller].id, emailOf(people[caller]));
    expect((await end(caller, own.id))?.result).toBe("done");
    expect((await clients[caller].rpc("is_email_confirmed", { target: people[caller].id })).data).toBe(true);
  });

  test("does not change without the password and the code, checked just now, once", async () => {
    const own = people.owner.id;
    const args = () => ({ target: own, new_email: "new@example.com", change_id: randomUUID(), code_hash: hash("x") });
    const ask = async () => (await clients.owner.rpc("start_email_change", args())).error?.code;
    expect(await ask()).toBe(notProved);
    await prove(people.owner);
    expect(await ask()).toBeUndefined();
    expect(await ask()).toBe(notProved);
    await prove(people.owner);
    runSql("update private.identity_checks set checked_at = now() - interval '61 seconds';");
    expect(await ask()).toBe(notProved);
    // The session of somebody else does not count.
    await prove(people.employee);
    expect(await ask()).toBe(notProved);
    const foreign = await admin.rpc("note_identity_checked", { person: own, session: session(people.employee) });
    expect(foreign.error?.code).toBe(refused);
  });

  test("a code works for the person who started, for 5 guesses, 10 minutes, and only the newest", async () => {
    const target = await createPerson("employee");
    const first = await change("owner", target.id, `a-${target.id}@example.com`);
    expect((await end("superadmin", first.id))?.result).toBe("over");
    const second = await change("owner", target.id, `b-${target.id}@example.com`);
    expect((await end("owner", first.id))?.result).toBe("over");
    for (let count = 0; count < 5; count++) expect((await end("owner", second.id, "WRONG"))?.result).toBe("wrong");
    expect((await end("owner", second.id))?.result).toBe("over");
    const third = await change("owner", target.id, `c-${target.id}@example.com`);
    runSql(`update private.email_changes set started_at = now() - interval '601 seconds' where id = ${lit(third.id)};`);
    expect((await end("owner", third.id))?.result).toBe("over");
    expect(storedEmail(target.id)).toBe(emailOf(target));
  });

  test("stops after 5 in an hour, and does not take the address of somebody else", async () => {
    expect((await change("owner", people.owner.id, emailOf(people.investor))).code).toBe("23505");
    for (let count = 0; count < 5; count++) expect((await change("owner", people.owner.id, "n@example.com")).code).toBeUndefined();
    expect((await change("owner", people.owner.id, "n@example.com")).code).toBe(tooMany);
  });

  test("a change ends a code that is on its way to the old address", async () => {
    const person = await createPerson("employee");
    await signInWithAuthenticator(person);
    confirm(person);
    const { token } = await start(person);
    const { id } = await change("owner", person.id, `new-${person.id}@example.com`);
    expect((await end("owner", id))?.result).toBe("done");
    expect(await guess(token)).toBeNull();
    expect((await start(person)).rows).toEqual([]);
  });

  test("a changed address by any other way is not confirmed any more", async () => {
    const person = await createPerson("employee");
    await signInWithAuthenticator(person);
    confirm(person);
    runSql(`update public.profiles set email = ${lit(`other-${person.id}@example.com`)} where id = ${lit(person.id)};`);
    const { data } = await admin.rpc("start_recovery", {
      by_kind: "email", by_value: `other-${person.id}@example.com`, token_hash: key(),
    });
    expect(data).toEqual([]);
    expect((await clients.owner.rpc("is_email_confirmed", { target: person.id })).data).toBe(false);
  });
});
