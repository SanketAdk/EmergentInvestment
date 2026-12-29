import { randomBytes } from "node:crypto";
import { afterAll, expect, test } from "vitest";
import { lit, queryRows, runSql } from "../../scripts/local-supabase.mts";
import { admin } from "./fixtures";

const used: string[] = [];

/** Stands in for the HMAC that the server will make in stage 4. */
function newHash(): string {
  const hash = randomBytes(32).toString("hex");
  used.push(hash);
  return hash;
}

async function attempt(account: string, ip: string): Promise<boolean> {
  const { data, error } = await admin.rpc("begin_login_attempt", {
    account_hash: account,
    ip_hash: ip,
  });
  if (error) throw error;
  return data as boolean;
}

async function attempts(count: number, account: () => string, ip: () => string) {
  const answers: boolean[] = [];
  for (let i = 0; i < count; i++) answers.push(await attempt(account(), ip()));
  return answers;
}

function addAttempt(account: string, ip: string, age: string): void {
  runSql(`
    insert into private.login_attempts (account_hash, ip_hash, attempted_at)
    values (${lit(account)}, ${lit(ip)}, now() - interval ${lit(age)});
  `);
}

afterAll(() => {
  const list = used.map(lit).join(", ");
  runSql(`delete from private.login_attempts where account_hash in (${list}) or ip_hash in (${list});`);
});

test("5 per account and address, then refused", async () => {
  const [account, ip] = [newHash(), newHash()];
  expect(await attempts(6, () => account, () => ip)).toEqual([true, true, true, true, true, false]);
  expect(await attempt(account, newHash())).toBe(true);
  expect(await attempt(newHash(), ip)).toBe(true);
});

test("20 per account, from any address", async () => {
  const account = newHash();
  expect(await attempts(20, () => account, newHash)).toEqual(Array(20).fill(true));
  expect(await attempt(account, newHash())).toBe(false);
});

test("50 per address, for any account", async () => {
  const ip = newHash();
  expect(await attempts(50, newHash, () => ip)).toEqual(Array(50).fill(true));
  expect(await attempt(newHash(), ip)).toBe(false);
});

test("parallel guesses cannot slip past", async () => {
  const [account, ip] = [newHash(), newHash()];
  const samePair = await Promise.all(Array.from({ length: 30 }, () => attempt(account, ip)));
  expect(samePair.filter(Boolean)).toHaveLength(5);

  const busyIp = newHash();
  const sameAddress = await Promise.all(
    Array.from({ length: 60 }, () => attempt(newHash(), busyIp)),
  );
  expect(sameAddress.filter(Boolean)).toHaveLength(50);
});

test("a successful login clears that account and address only", async () => {
  const [account, ip, otherIp] = [newHash(), newHash(), newHash()];
  await attempts(5, () => account, () => ip);
  await attempts(5, () => account, () => otherIp);
  const { error } = await admin.rpc("clear_login_attempts", { account_hash: account, ip_hash: ip });
  expect(error).toBeNull();
  expect(await attempt(account, ip)).toBe(true);
  expect(await attempt(account, otherIp)).toBe(false);
});

test("attempts stop counting after 15 minutes", async () => {
  const [account, ip] = [newHash(), newHash()];
  for (let i = 0; i < 5; i++) addAttempt(account, ip, "14 minutes");
  expect(await attempt(account, ip)).toBe(false);
  runSql(`
    update private.login_attempts set attempted_at = now() - interval '16 minutes'
    where account_hash = ${lit(account)};
  `);
  expect(await attempt(account, ip)).toBe(true);
});

test("attempts older than 24 hours are deleted, newer ones kept", async () => {
  const [old, recent, ip] = [newHash(), newHash(), newHash()];
  addAttempt(old, ip, "24 hours 1 minute");
  addAttempt(recent, ip, "23 hours 59 minutes");
  await attempt(newHash(), newHash());
  expect(
    queryRows(
      `select account_hash from private.login_attempts where account_hash in (${lit(old)}, ${lit(recent)})`,
    ),
  ).toEqual([{ account_hash: recent }]);
});

test("a readable value is refused, so only hashes are ever stored", async () => {
  const { error } = await admin.rpc("begin_login_attempt", {
    account_hash: "someone@example.com",
    ip_hash: newHash(),
  });
  expect(error?.code).toBe("23514");
});
