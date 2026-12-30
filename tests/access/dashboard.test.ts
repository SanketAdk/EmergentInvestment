import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { lit, queryRows, runSql, visitorClient } from "../../scripts/local-supabase.mts";
import {
  admin,
  type Client,
  createItems,
  createPerson,
  type Person,
  removeTestData,
  type Role,
  signIn,
  signInWithAuthenticator,
} from "./fixtures";

/*
 * Logins and visits. What would add to the counts of this computer happens in a
 * transaction that is undone.
 */

const refused = "42501";
const people = {} as Record<Role, Person>;
const clients = {} as Record<Role | "visitor" | "owner without the code", Client>;

beforeAll(async () => {
  removeTestData();
  for (const role of ["superadmin", "owner", "employee", "investor"] as const) {
    people[role] = await createPerson(role);
  }
  createItems(people.investor);
  clients.visitor = visitorClient();
  clients.investor = (await signIn(people.investor)).reader;
  for (const role of ["superadmin", "owner", "employee"] as const) {
    clients[role] = (await signInWithAuthenticator(people[role])).reader;
  }
  clients["owner without the code"] = (await signIn(people.owner)).reader;
}, 60_000);
afterAll(removeTestData);

/** Runs statements from nothing counted, and answers what they select as "name value". */
const undone = (sql: string) =>
  runSql(`
    begin;
    truncate private.page_views, private.downloads, private.visitor_patterns, private.visitor_days,
      private.visitor_months, private.visit_limits, public.login_records, public.login_overflow;
    ${sql}
    rollback;
  `);
const asManager = `select 'as ' || (set_config('request.jwt.claims', (
  select json_build_object('sub', s.user_id, 'session_id', s.id, 'aal', 'aal2', 'role', 'authenticated')
  from auth.sessions s where s.user_id = OWNER order by s.created_at limit 1)::text, true) is not null);`;

describe("who reads the dashboard", () => {
  test("only the superadmin and the owner, after the code", async () => {
    const { error } = await admin.rpc("record_login", {
      used_entrance: "investor", person: people.investor.id, result: "ok", used_device: "Firefox on Linux, computer",
    });
    expect(error).toBeNull();
    for (const [who, client] of Object.entries(clients)) {
      const isManager = who === "superadmin" || who === "owner";
      const logins = await client.from("login_records").select("name, role").eq("account", people.investor.id);
      expect(logins.data ?? [], who).toEqual(isManager ? [{ name: "Test Person", role: "investor" }] : []);
      const more = await client.from("login_overflow").select("day");
      if (!isManager) expect(more.data ?? [], who).toEqual([]);
      const report = await client.rpc("traffic_report");
      expect(report.error?.code, who).toBe(isManager ? undefined : refused);
    }
    expect((await admin.rpc("traffic_report")).error?.code).toBe(refused);
  });

  test("nobody writes to it, and only our server adds a login", async () => {
    const login = { used_entrance: "staff", person: null, result: "ok", used_device: null };
    for (const [who, client] of Object.entries(clients)) {
      expect((await client.rpc("record_login", login)).error?.code, who).toBe(refused);
      const row = { entrance: "staff", outcome: "ok" };
      expect((await client.from("login_records").insert(row)).error?.code, who).toBe(refused);
      expect((await client.from("login_records").delete().neq("id", 0)).error?.code, who).toBe(refused);
    }
    expect((await admin.from("login_records").select("id")).error?.code).toBe(refused);
  });

  test("visits are counted only through our server, which acts as a visitor", async () => {
    // Neither names anything that exists, so nothing is counted.
    const visit = { visited: "/access-test-no-such", address_hash: "access-test", day_point: 1, month_point: 1 };
    const file = { item: randomUUID(), address_hash: "access-test" };
    for (const [who, client] of Object.entries(clients)) {
      const code = who === "visitor" ? undefined : refused;
      expect((await client.rpc("record_visit", visit)).error?.code, who).toBe(code);
      expect((await client.rpc("record_download", file)).error?.code, who).toBe(code);
    }
    expect(queryRows("select 1 from private.page_views where path like '/access-test%'")).toEqual([]);
  });
});

describe("logins", () => {
  test("an unknown account is only that, and a name stays after the account is deleted", () => {
    const answer = undone(`
      insert into auth.users (id) values ('00000000-0000-4000-8000-00000000d1d1');
      insert into public.profiles (id, role, full_name, email)
        values ('00000000-0000-4000-8000-00000000d1d1', 'investor', 'TEST leaving', 'access-test-leaving@example.com');
      select public.record_login('investor', '00000000-0000-4000-8000-00000000d1d1', 'ok', 'Chrome on Android, phone');
      select public.record_login('investor', '00000000-0000-4000-8000-00000000d1d1', 'password', 'x@example.com');
      select public.record_login('staff', null, 'password', null);
      select public.record_login('staff', gen_random_uuid(), 'password', null);
      delete from auth.users where id = '00000000-0000-4000-8000-00000000d1d1';
      select 'rows ' || json_agg(json_build_array(r.outcome, r.name, r.role, r.device, r.account is null) order by r.id)::text
        from public.login_records r;
    `);
    expect(JSON.parse(/rows (.*)/.exec(answer)?.[1] ?? "")).toEqual([
      ["ok", "TEST leaving", "investor", "Chrome on Android, phone", false],
      ["password", "TEST leaving", "investor", null, false],
      ["password", null, null, null, true],
      ["password", null, null, null, true],
    ]);
  });

  test("failed ones have a daily limit, apart for each account, and are then only counted", () => {
    const answer = undone(`
      select public.record_login('staff', null, 'password', null) from generate_series(1, 130);
      select public.record_login('staff', ${lit(people.owner.id)}, 'code', null) from generate_series(1, 55);
      select public.record_login('staff', ${lit(people.owner.id)}, 'ok', null);
      select public.record_login('staff', ${lit(people.employee.id)}, 'limit', null);
      select 'unknown ' || count(*) from public.login_records where account is null;
      select 'owner ' || count(*) from public.login_records where account = ${lit(people.owner.id)};
      select 'employee ' || count(*) from public.login_records where account = ${lit(people.employee.id)};
      select 'more ' || times from public.login_overflow where day = private.today();
    `);
    for (const line of ["unknown 100", "owner 51", "employee 1", "more 35"]) expect(answer).toContain(line);
  });
});

describe("visits", () => {
  const visit = (path: string, visitor = 1, address = "a") =>
    `select public.record_visit(${lit(path)}, ${lit(address)}, ${visitor}, ${visitor + 100});`;

  test("only pages that everybody can open now are counted", () => {
    const answer = undone(`
      insert into public.pages (slug, title, status, hidden, published_at) values
        ('access-test-live', 'TEST', 'published', false, now()),
        ('access-test-hidden', 'TEST', 'published', true, now()),
        ('access-test-draft', 'TEST', 'draft', false, null);
      ${[
        "/", "/insights", "/documents", "/access-test-live", "/insights/access-test-public",
        "/home", "/access-test-hidden", "/access-test-draft", "/no-such", "/admin", "/portal", "/login",
        "/documents/access-test-public", "/insights/access-test-investors", "/insights/access-test-selected",
        "/insights/access-test-draft-public", "/insights/access-test-future-public",
      ].map((path) => visit(path)).join("\n")}
      select 'paths ' || string_agg(path, ' ' order by path collate "C") from private.page_views;
    `);
    expect(answer).toContain(
      "paths / /access-test-live /documents /insights /insights/access-test-public",
    );
  });

  test("visitors are an estimate from points, and a point counts once", () => {
    const answer = undone(`
      ${visit("/", 1) + visit("/", 1) + visit("/insights", 1) + visit("/", 2)}
      select 'few ' || visitors || ' ' || month_so_far from private.visitor_days;
      select 'views ' || sum(times) from private.page_views;
      select count(private.mark_visitor('test', (random() * 16383)::int)) from generate_series(1, 1000);
      select 'many ' || private.mark_visitor('test', 0);
      select 'size ' || max(octet_length(pattern)) from private.visitor_patterns;
    `);
    expect(answer).toContain("few 2 2");
    expect(answer).toContain("views 4");
    expect(answer).toContain("size 2048");
    const many = Number(/many (\d+)/.exec(answer)?.[1]);
    expect(many).toBeGreaterThan(940);
    expect(many).toBeLessThan(1060);
  });

  test("one address is counted 300 times an hour, and the site 20000 times a day", () => {
    const answer = undone(`
      select count(public.record_visit('/', 'one', 1, 1)) from generate_series(1, 320);
      select 'one ' || sum(times) from private.page_views;
      ${visit("/", 1, "two")}
      select 'two ' || sum(times) from private.page_views;
      update private.page_views set times = 20000;
      ${visit("/", 1, "three")}
      select 'full ' || sum(times) from private.page_views;
      update private.visit_limits set hour = hour - interval '1 hour';
      ${visit("/", 1, "four")}
      select 'hashes ' || string_agg(ip_hash, ' ') from private.visit_limits;
    `);
    for (const line of ["one 300", "two 301", "full 20000", "hashes four"]) expect(answer).toContain(line);
  });

  test("the report compares the same days, and old counts go", () => {
    const month = "date_trunc('month', private.today()::timestamp)::date";
    const answer = undone(`
      insert into private.page_views (day, path, times) values
        (${month}, '/', 7),
        ((${month} - interval '1 month')::date, '/', 5),
        ((${month} - interval '13 months')::date, '/', 3),
        ((${month} - interval '14 months')::date, '/', 1000);
      -- After the same day of last month, unless today is the last one.
      insert into private.page_views (day, path, times)
        select (${month} - interval '1 month')::date + (private.today() - ${month}) + 1, '/', 100
        where (${month} - interval '1 month')::date + (private.today() - ${month}) + 1 < ${month};
      insert into private.visitor_days (day, visitors, month_so_far) values
        ((${month} - interval '1 month')::date, 4, 4);
      insert into private.visitor_months (month, visitors) values (${month}, 6);
      insert into private.downloads (day, publication_id, times)
        select private.today(), id, 2 from public.publications where slug = 'access-test-public';
      ${asManager.replace("OWNER", lit(people.owner.id))}
      select 'report ' || public.traffic_report()::text;
      update private.housekeeping set last_day = '2000-01-01';
      select private.remove_old_records();
      select 'oldest ' || (min(day) = (${month} - interval '13 months')::date) from private.page_views;
    `);
    const report = JSON.parse(/report (.*)/.exec(answer)?.[1] ?? "") as Record<string, unknown>;
    expect(report).toMatchObject({
      thisMonth: { views: 7, visitors: 6, downloads: 2 },
      lastMonth: { views: 5, visitors: 4, downloads: 0 },
      pages: [{ path: "/", times: 7 }],
      files: [{ title: "TEST public", isPublic: true, times: 2 }],
    });
    expect(report.months).toHaveLength(12);
    expect(answer).toContain("oldest true");
  });

  test("only published items count as downloads", () => {
    const download = (slug: string) =>
      `select public.record_download((select id from public.publications where slug = 'access-test-${slug}'), 'x');`;
    const answer = undone(`
      ${download("public") + download("public") + download("selected") + download("draft-public")}
      select 'files ' || string_agg(p.slug || ':' || d.times, ' ' order by p.slug)
        from private.downloads d join public.publications p on p.id = d.publication_id;
    `);
    expect(answer).toContain("files access-test-public:2 access-test-selected:1");
  });
});

test("no address and nothing typed has a place in these tables", () => {
  const columns = queryRows<{ name: string }>(`
    select c.table_name || '.' || c.column_name as name from information_schema.columns c
    where c.table_name in ('login_records', 'login_overflow', 'page_views', 'downloads', 'visitor_patterns',
      'visitor_days', 'visitor_months', 'visit_limits') order by 1
  `).map(({ name }) => name);
  expect(columns).toEqual([
    "downloads.day", "downloads.publication_id", "downloads.times",
    "login_overflow.day", "login_overflow.times",
    "login_records.account", "login_records.at", "login_records.device", "login_records.entrance",
    "login_records.id", "login_records.name", "login_records.outcome", "login_records.role",
    "page_views.day", "page_views.path", "page_views.times",
    "visit_limits.hour", "visit_limits.ip_hash", "visit_limits.times",
    "visitor_days.day", "visitor_days.month_so_far", "visitor_days.visitors",
    "visitor_months.month", "visitor_months.visitors",
    "visitor_patterns.pattern", "visitor_patterns.period",
  ]);
});
