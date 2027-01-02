import { randomUUID } from "node:crypto";
import { appendFileSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { dirname } from "node:path";
import {
  adminClient,
  insertProfile,
  lit,
  queryRows,
  randomPassword,
  runSql,
  tokenClient,
  visitorClient,
} from "../../scripts/local-supabase.mts";
import { totpCode } from "./totp.mts";

export type Client = ReturnType<typeof visitorClient>;
export type Person = { id: string; loginEmail: string; password: string };
export type Role = "superadmin" | "owner" | "employee" | "investor";

const slugPrefix = "access-test-";

/** Titles, by short name. Draft and future items come in two forms, so that
 *  only the status or the date is holding them back. */
export const titles = {
  public: "TEST public",
  investors: "TEST all investors",
  selected: "TEST selected",
  "draft-public": "TEST draft, marked public",
  "draft-selected": "TEST draft, granted",
  "future-public": "TEST future, marked public",
  "future-selected": "TEST future, granted",
} as const;
export type ItemName = keyof typeof titles;
export const itemNames = Object.keys(titles) as ItemName[];

export const admin = adminClient();

/*
 * The files that these tests add, one in each line. On disk, so that the next run
 * also removes what a run left that was stopped: on 30 December 2026 the computer
 * went off in the middle of one, and two records stayed without their files.
 */
const filesList = "playwright/.cache/access-files.txt";

/** Call it before adding the file. */
export function noteFile(bucket: string, path: string): void {
  mkdirSync(dirname(filesList), { recursive: true });
  appendFileSync(filesList, `${bucket} ${path}\n`);
}

/** Before and after the tests of a file. A record is removed too when its file is gone already. */
export async function removeFiles(): Promise<void> {
  let lines: string[];
  try {
    lines = readFileSync(filesList, "utf8").split("\n").filter(Boolean);
  } catch {
    return;
  }
  const paths = lines.map((line) => lit(line.split(" ")[1] ?? "")).join(", ");
  runSql(`delete from public.pdf_files where path in (${paths || "null"});`);
  const byBucket = Map.groupBy(lines.map((line) => line.split(" ")), ([bucket]) => bucket ?? "");
  for (const [bucket, files] of byBucket) {
    const { error } = await admin.storage.from(bucket).remove(files.map(([, path]) => path ?? ""));
    // The list stays, for the next try.
    if (error) throw error;
  }
  rmSync(filesList);
}

export function removeTestData(): void {
  runSql(`
    -- First: without its item, the record of a PDF cannot be told from a real one.
    delete from public.pdf_files where publication_id in
      (select id from public.publications where slug like ${lit(`${slugPrefix}%`)});
    delete from public.publications where slug like ${lit(`${slugPrefix}%`)};
    delete from public.pages where slug like ${lit(`${slugPrefix}%`)};
    delete from public.media where alt like 'TEST access%';
    delete from public.activity_log
      where action like 'access-test%' or 'Test Person' in (actor_name, target_label)
        or actor in (select id from auth.users where raw_app_meta_data ? 'access_test');
    delete from public.login_records where name = 'Test Person';
    delete from private.pdf_copies where investor_name = 'Test Person';
    delete from auth.users where raw_app_meta_data ? 'access_test';
  `);
}

export async function createPerson(
  role: Role,
  options: { status?: "active" | "disabled"; mustChange?: boolean } = {},
): Promise<Person> {
  const id = randomUUID();
  const contact = `${id}@example.com`;
  const person: Person = {
    id,
    loginEmail: role === "owner" ? contact : `${id}@logins.emergentinvestment.com`,
    password: randomPassword(),
  };
  const created = await admin.auth.admin.createUser({
    id,
    email: person.loginEmail,
    password: person.password,
    email_confirm: true,
    app_metadata: { access_test: true },
  });
  if (created.error) throw created.error;
  insertProfile({
    id,
    role,
    status: options.status,
    name: "Test Person",
    username: role === "investor" ? null : `t${id.replaceAll("-", "").slice(0, 20)}`,
    email: contact,
    mustChange: options.mustChange,
  });
  return person;
}

/** Signs in for real. `token` is the access token as it was at that moment. */
export async function signIn(person: Person) {
  const client = visitorClient();
  const { data, error } = await client.auth.signInWithPassword({
    email: person.loginEmail,
    password: person.password,
  });
  if (error) throw error;
  return { client, token: data.session.access_token, reader: tokenClient(data.session.access_token) };
}

/** Registers an authenticator, passes its code and returns the aal2 session.
 *  Supabase may end the person's other aal1 sessions here, so do this first. */
export async function signInWithAuthenticator(person: Person) {
  const { client } = await signIn(person);
  const enrolled = await client.auth.mfa.enroll({ factorType: "totp" });
  if (enrolled.error) throw enrolled.error;
  if (enrolled.data.type !== "totp") throw new Error("Expected a TOTP factor");
  const verified = await client.auth.mfa.challengeAndVerify({
    factorId: enrolled.data.id,
    code: totpCode(enrolled.data.totp.secret),
  });
  if (verified.error) throw verified.error;
  const token = verified.data.access_token;
  return { client, token, reader: tokenClient(token) };
}

/** Adds every item, granting the "selected" ones to one investor. Returns their ids. */
export function createItems(grantedTo: Person): Record<ItemName, string> {
  const values = itemNames.map((name) => {
    const [state, audience] = name.includes("-") ? name.split("-") : ["published", name];
    const status = state === "draft" ? "draft" : "published";
    const date = state === "future" ? "now() + interval '1 day'" : "now() - interval '1 day'";
    return `(${lit(slugPrefix + name)}, 'article', ${lit(audience ?? null)}, ${lit(status)}, ${lit(titles[name])}, ${date})`;
  });
  runSql(`
    insert into public.publications (slug, kind, visibility, status, title, published_at)
    values ${values.join(",\n")};
    insert into public.publication_access (publication_id, investor_id)
    select id, ${lit(grantedTo.id)} from public.publications
    where slug like ${lit(`${slugPrefix}%`)} and visibility = 'selected';
  `);
  const rows = queryRows<{ id: string; slug: string }>(
    `select id, slug from public.publications where slug like ${lit(`${slugPrefix}%`)}`,
  );
  return Object.fromEntries(
    rows.map((row) => [row.slug.slice(slugPrefix.length), row.id]),
  ) as Record<ItemName, string>;
}

/** The titles of every test item this client can list. Sample data is ignored. */
export async function listTitles(client: Client): Promise<string[]> {
  const { data, error } = await client.from("publications").select("slug, title");
  if (error) throw error;
  return (data as { slug: string; title: string }[])
    .filter((row) => row.slug.startsWith(slugPrefix))
    .map((row) => row.title)
    .sort();
}

export function titlesOf(names: readonly ItemName[]): string[] {
  return names.map((name) => titles[name]).sort();
}
