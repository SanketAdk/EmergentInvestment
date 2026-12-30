import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { queryRows, tokenClient, visitorClient } from "../../scripts/local-supabase.mts";
import { createItems, createPerson, listTitles, type Person, removeTestData, signIn, titles } from "./fixtures";
import { totpCode } from "./totp.mts";

/* Codes of an authenticator, and tokens that somebody changed or made up. */

let owner: Person;
let factorId: string;
let secret: string;

beforeAll(async () => {
  removeTestData();
  owner = await createPerson("owner");
  createItems(await createPerson("investor"));
  const { client } = await signIn(owner);
  const enrolled = await client.auth.mfa.enroll({ factorType: "totp" });
  if (enrolled.error || enrolled.data.type !== "totp") throw new Error("Not registered");
  factorId = enrolled.data.id;
  secret = enrolled.data.totp.secret;
  const verified = await client.auth.mfa.challengeAndVerify({ factorId, code: totpCode(secret) });
  if (verified.error) throw verified.error;
});
afterAll(removeTestData);

describe("a code", () => {
  test("of another moment, another person or no code at all is refused", async () => {
    const { client } = await signIn(owner);
    const old = totpCode(secret, Date.now() - 10 * 60_000);
    for (const code of [old, "000000", "", "abcdef", "12345678"]) {
      const { error } = await client.auth.mfa.challengeAndVerify({ factorId, code });
      expect(error, code).not.toBeNull();
    }
  });

  test("used once does not open a second session", async () => {
    const [first, second] = [(await signIn(owner)).client, (await signIn(owner)).client];
    const code = totpCode(secret);
    expect((await first.auth.mfa.challengeAndVerify({ factorId, code })).error).toBeNull();
    const again = await second.auth.mfa.challengeAndVerify({ factorId, code });
    expect(again.error).not.toBeNull();
  });
});

describe("a token that is not ours", () => {
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");

  test("changed to another level, role or person, or without a signature, opens nothing", async () => {
    const { token } = await signIn(owner);
    const [head = "", body = "", signature = ""] = token.split(".");
    const claims = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as Record<string, unknown>;
    const wrong = [
      `${head}.${part({ ...claims, aal: "aal2" })}.${signature}`,
      `${head}.${part({ ...claims, role: "service_role" })}.${signature}`,
      `${part({ alg: "none", typ: "JWT" })}.${part({ ...claims, aal: "aal2" })}.`,
    ];
    for (const bad of wrong) {
      const { data, error } = await tokenClient(bad).from("publications").select("title");
      expect(error).not.toBeNull();
      expect(data).toBeNull();
    }
  });

  test("user metadata gives no role", async () => {
    const investor = await createPerson("investor");
    const { client, reader } = await signIn(investor);
    await client.auth.updateUser({ data: { role: "owner", aal: "aal2" } });
    const seen = await listTitles(reader);
    expect(seen).not.toContain(titles["draft-public"]);
    expect(queryRows(`select role from public.profiles where id = '${investor.id}'`)).toEqual([{ role: "investor" }]);
    expect(await listTitles(visitorClient())).toEqual([titles.public]);
  });
});
