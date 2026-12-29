import { randomBytes, randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { lit, queryRows, runSql, visitorClient } from "../../scripts/local-supabase.mts";
import {
  admin,
  type Client,
  createPerson,
  removeTestData,
  signIn,
  signInWithAuthenticator,
} from "./fixtures";

/* What visitors send. Only the owner may read or delete it. */

const refused = "42501";
const brokenRule = "23514";
const mark = `TEST access ${randomUUID()}`;
const visitor = visitorClient();
const used: string[] = [];
const people: Record<string, Client> = {};
let asOwner: Client;

function newHash(): string {
  const hash = randomBytes(32).toString("hex");
  used.push(hash);
  return hash;
}
const send = (client: Client, hash: string, change: Record<string, string> = {}) =>
  client.rpc("send_message", {
    ip_hash: hash,
    sender_name: "TEST Visitor",
    sender_email: "test@example.com",
    message_subject: mark,
    message_body: "TEST body",
    ...change,
  });
const mine = () =>
  queryRows<{ id: string }>(`select id from public.messages where subject = ${lit(mark)} order by id`);

/** The attempts of these tests only. */
const forget = () =>
  runSql(`delete from private.message_attempts where ip_hash in (${used.map(lit).join(", ") || "null"});`);
const clear = () => {
  runSql(`delete from public.messages where subject = ${lit(mark)};`);
  forget();
};

beforeAll(async () => {
  removeTestData();
  asOwner = (await signInWithAuthenticator(await createPerson("owner"))).client;
  people["owner without the code"] = (await signIn(await createPerson("owner"))).client;
  people.investor = (await signIn(await createPerson("investor"))).client;
  people.visitor = visitor;
});
beforeEach(clear);
afterAll(() => {
  clear();
  removeTestData();
});

describe("reading and deleting", () => {
  test("nobody but the owner reads or deletes a message", async () => {
    expect((await send(visitor, newHash())).data).toBe(true);
    const [message] = mine();
    for (const [who, client] of Object.entries(people)) {
      const read = await client.from("messages").select("id, body");
      expect(read.data ?? [], who).toEqual([]);
      await client.from("messages").delete().eq("id", message?.id ?? "");
      expect(mine(), who).toHaveLength(1);
    }
    expect((await admin.from("messages").select("id")).error?.code).toBe(refused);

    const read = await asOwner.from("messages").select("name, email, body").eq("subject", mark);
    expect(read.data).toEqual([{ name: "TEST Visitor", email: "test@example.com", body: "TEST body" }]);
    await asOwner.from("messages").delete().eq("id", message?.id ?? "");
    expect(mine()).toEqual([]);
  });

  test("nobody writes past the function, or changes a message, not even the owner", async () => {
    const row = { name: "TEST", email: "a@example.com", subject: mark, body: "TEST" };
    for (const client of [...Object.values(people), asOwner, admin]) {
      expect((await client.from("messages").insert(row)).error?.code).toBe(refused);
      expect((await client.from("messages").update({ body: "x" }).eq("subject", mark)).error?.code).toBe(refused);
    }
    expect((await send(asOwner, newHash())).error?.code).toBe(refused);
    expect((await send(admin, newHash())).error?.code).toBe(refused);
    expect(mine()).toEqual([]);
  });
});

describe("limits", () => {
  const add = (hash: string, count: number, age: string) =>
    runSql(`
      insert into private.message_attempts (ip_hash, attempted_at)
      select ${lit(hash)}, now() - interval ${lit(age)} from generate_series(1, ${count});
    `);

  test("5 in an hour for one address, also when they come at the same moment", async () => {
    const hash = newHash();
    const answers = await Promise.all(Array.from({ length: 8 }, () => send(visitor, hash)));
    expect(answers.filter(({ data }) => data === true)).toHaveLength(5);
    expect(mine()).toHaveLength(5);
    expect((await send(visitor, newHash())).data).toBe(true);
  });

  test("20 in a day for one address", async () => {
    const hash = newHash();
    add(hash, 19, "2 hours");
    expect((await send(visitor, hash)).data).toBe(true);
    expect((await send(visitor, hash)).data).toBe(false);
  });

  test("200 in a day for everyone, and yesterday does not count", async () => {
    const before = queryRows<{ count: number }>(
      "select count(*) from private.message_attempts where attempted_at > now() - interval '24 hours'",
    )[0]?.count ?? 0;
    add(newHash(), 300, "25 hours");
    add(newHash(), 199 - before, "3 hours");
    expect((await send(visitor, newHash())).data).toBe(true);
    expect((await send(visitor, newHash())).data).toBe(false);
  });

  test("a message that is empty, too long or without a real address is refused", async () => {
    const wrong: Record<string, string>[] = [
      { sender_name: " " },
      { sender_name: "x".repeat(101) },
      { sender_email: "nobody" },
      { sender_email: "a@example.com\nBcc: b@example.com" },
      { message_subject: "x".repeat(151) },
      { message_body: "x".repeat(5001) },
      { ip_hash: "192.0.2.1" },
    ];
    for (const change of wrong) {
      expect((await send(visitor, newHash(), change)).error?.code, JSON.stringify(change).slice(0, 60)).toBe(brokenRule);
    }
    expect(mine()).toEqual([]);
  });
});

test("only the owner sees where images are used", async () => {
  for (const [who, client] of Object.entries(people)) {
    expect((await client.rpc("image_uses")).error?.code, who).toBe(refused);
  }
  expect((await asOwner.rpc("image_uses")).error).toBeNull();
});
