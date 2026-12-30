import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { localSupabase, queryRows } from "../../scripts/local-supabase.mts";

/* What the public gets must not name the staff, and must hold no key. */

test("the files for the browser hold no key and no name of a secret", () => {
  const { secretKey } = localSupabase();
  const secrets = [secretKey, "sb_secret_", "service_role", "SUPABASE_SECRET_KEY", "LOGIN_THROTTLE_SECRET", "RESEND_API_KEY", "CONTACT_EMAIL_TO"];
  const files = readdirSync(".next/static", { recursive: true, encoding: "utf8" }).filter((name) => /\.(js|css|json|map)$/.test(name));
  expect(files.length).toBeGreaterThan(10);
  expect(files.filter((name) => name.endsWith(".map"))).toEqual([]);
  for (const name of files) {
    const text = readFileSync(join(".next/static", name), "utf8");
    for (const secret of secrets) expect(text.includes(secret), `${name} holds a secret`).toBe(false);
  }
});

test("no public address names an account", async ({ request }) => {
  const people = queryRows<{ full_name: string; id: string; email: string | null }>(
    "select p.full_name, p.id::text, u.email from public.profiles p join auth.users u on u.id = p.id",
  );
  const words = people.flatMap(({ full_name, id, email }) => [full_name, id, email ?? ""]).filter((word) => word.length > 5);
  for (const path of ["/", "/insights", "/documents", "/login", "/feed.xml", "/sitemap.xml", "/robots.txt", "/latest.json", "/no-such"]) {
    const text = await (await request.get(path)).text();
    // Not said which: a real name does not belong in a test log.
    for (const word of words) expect(text.includes(word), `${path} names an account`).toBe(false);
  }
});
