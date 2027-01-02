import { randomUUID } from "node:crypto";
import { readdirSync } from "node:fs";
import { type APIResponse, type Browser, expect, type Page, test } from "@playwright/test";
import { adminClient, changeProfile, lit, localSupabase, queryRows, runSql } from "../../scripts/local-supabase.mts";
import { samplePdf } from "../../scripts/sample-pdf.mts";
import {
  createPerson,
  heading,
  investorPage,
  logIn,
  newVisitor,
  ownerPage,
  type Person,
  removePeople,
} from "../accounts/people.mts";
import { address as pageAddress, removePages } from "../cms/pages.mts";
import { removeImages } from "../cms/stored-images.mts";
import { record } from "../made.mts";
import { address, askPassword, removeResearch } from "../research/items.mts";
import { removeMessages } from "../site/settings.mts";

/*
 * Every address of the site, asked for by every kind of person, in every form in
 * which a browser can ask. The list of addresses comes from the folders, so a new
 * screen fails here until somebody says who may open it.
 */

const clean = async () => {
  await removeResearch();
  removePages();
  removeMessages();
  await removeImages();
  await removePeople();
};
test.beforeAll(clean);
test.afterAll(clean);

const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);
const word = (kind: string) => `E2E${kind}${randomUUID().replaceAll("-", "").slice(0, 12)}`;
/** One word for each secret. Found in an answer, it says what got out. */
const secret = { exclusive: word("exclusive"), draft: word("draft"), page: word("page"), message: word("message") };

type Item = { id: string; slug: string; pdf: string; pdfId: string; image: string; imageId: string };

/** An item with a text, a picture and a PDF, straight into the database. */
async function item(name: string, visibility: string, status: string, text: string, date = "now() - interval '1 day'"): Promise<Item> {
  const files = adminClient().storage;
  const made = { id: randomUUID(), slug: address(name), pdf: `${randomUUID()}.pdf`, pdfId: randomUUID(), image: `${randomUUID()}.png`, imageId: randomUUID() };
  const alt = record("images", `E2E ${text} picture ${made.imageId}`);
  const body = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: `${text} body` }] }] };
  const cover = { mediaId: made.imageId, alt, decorative: false };
  const content = {
    title: `${text} title`, summary: `${text} summary`, date: "2020-01-31", category: "", tags: [], titleNe: "", summaryNe: "", bodyNe: null,
    fileId: made.pdfId, cover, body,
  };
  for (const [bucket, path, content, contentType] of [
    ["private-pdfs", made.pdf, samplePdf(text), "application/pdf"],
    ["private-files", made.image, png, "image/png"],
  ] as const) {
    const { error } = await files.from(bucket).upload(path, content, { contentType });
    if (error) throw error;
  }
  runSql(`
    insert into public.media (id, path, alt, mime_type, width, height)
      values (${lit(made.imageId)}, ${lit(made.image)}, ${lit(alt)}, 'image/png', 1, 1);
    insert into public.publications (id, slug, kind, visibility, status, title, summary, body, cover, image_ids, file_path, published_at)
      values (${lit(made.id)}, ${lit(made.slug)}, 'article', ${lit(visibility)}, ${lit(status)}, ${lit(`${text} title`)}, ${lit(`${text} summary`)},
        ${lit(JSON.stringify(body))}, ${lit(JSON.stringify(cover))}, array[${lit(made.imageId)}]::uuid[], ${lit(made.pdf)}, ${date});
    insert into public.pdf_files (id, publication_id, path, name, size_bytes)
      values (${lit(made.pdfId)}, ${lit(made.id)}, ${lit(made.pdf)}, ${lit(`${text}.pdf`)}, 600);
    insert into public.revisions (publication_id, number, content, published_at)
      values (${lit(made.id)}, 1, ${lit(JSON.stringify(content))}, ${status === "published" ? "now()" : "null"});
  `);
  return made;
}

const readers = (id: string, ...people: Person[]) =>
  runSql(`
    delete from public.publication_access where publication_id = ${lit(id)};
    ${people.map((person) => `insert into public.publication_access (publication_id, investor_id) values (${lit(id)}, ${lit(person.id)});`).join("\n")}
  `);

const roles = ["visitor", "investor A", "investor B", "disabled", "staff without the code", "employee", "owner", "superadmin"] as const;
type Role = (typeof roles)[number];
const investors: readonly Role[] = ["investor A", "investor B"];
const staff: readonly Role[] = ["employee", "owner", "superadmin"];
const managers: readonly Role[] = ["owner", "superadmin"];
const everyone: readonly Role[] = roles;

async function everybody(browser: Browser) {
  const people = {
    a: await createPerson("investor"),
    b: await createPerson("investor"),
    disabled: await createPerson("investor"),
    employee: await createPerson("employee"),
    owner: await createPerson("owner"),
    superadmin: await createPerson("superadmin"),
  };
  const halfway = await newVisitor(browser);
  await logIn(halfway, "/admin", people.owner.email, people.owner.password);
  await expect(heading(halfway, "Enter your code")).toBeVisible();
  const pages: Record<Role, Page> = {
    visitor: await newVisitor(browser),
    "investor A": await investorPage(browser, people.a),
    "investor B": await investorPage(browser, people.b),
    disabled: await investorPage(browser, people.disabled),
    "staff without the code": halfway,
    employee: await ownerPage(browser, people.employee),
    owner: await ownerPage(browser, people.owner),
    superadmin: await ownerPage(browser, people.superadmin),
  };
  changeProfile(people.disabled.id, { status: "disabled" });
  return { people, pages };
}

/** The ways in which a browser, or somebody who plays one, asks for the same screen. */
const forms: Record<string, Record<string, string>> = {
  page: {},
  data: { rsc: "1" },
  "data ahead of a click": { rsc: "1", "next-router-prefetch": "1" },
  "a part of it": { rsc: "1", "next-router-prefetch": "1", "next-router-segment-prefetch": "/_tree" },
  "past the proxy": { "x-middleware-subrequest": "src/proxy:src/proxy:src/proxy:src/proxy:src/proxy" },
};

/** Each folder with a screen, as an address pattern. */
const patterns = readdirSync("src/app", { recursive: true, encoding: "utf8" })
  .filter((file) => /(^|\/)(page\.tsx|route\.ts|robots\.ts|sitemap\.ts)$/.test(file))
  .map((file) => `/${file.replace(/\/?(page\.tsx|route\.ts)$/, "").replace("robots.ts", "robots.txt").replace("sitemap.ts", "sitemap.xml").replace(/\(public\)\/?/, "")}`)
  .sort();

test("each screen opens for exactly the right people, and no answer holds more than it should", async ({ browser }) => {
  test.setTimeout(600_000);
  const { people, pages } = await everybody(browser);
  const exclusive = await item("exclusive", "selected", "published", secret.exclusive);
  readers(exclusive.id, people.a);
  const draft = await item("draft", "public", "draft", secret.draft);
  const open = await item("open", "public", "published", word("open"));
  const page = { id: randomUUID(), slug: pageAddress("draft") };
  const subject = record("messages", secret.message);
  runSql(`
    insert into public.pages (id, slug, title, status) values (${lit(page.id)}, ${lit(page.slug)}, ${lit(secret.page)}, 'draft');
    insert into public.revisions (page_id, number, content)
      values (${lit(page.id)}, 1, ${lit(JSON.stringify({ title: secret.page, searchTitle: "", searchDescription: "", sections: [] }))});
    insert into public.messages (name, email, subject, body) values ('E2E sender', 'e2e@example.com', ${lit(subject)}, ${lit(secret.message)});
  `);

  // Who may open what, by pattern. `at` fills in the address.
  const inPublic = { who: everyone, private: false };
  const forStaff = { who: staff, private: true };
  const forManagers = { who: managers, private: true };
  const forInvestors = { who: investors, private: true };
  const nobody = { who: [] as readonly Role[], private: true };
  type Rule = { who: readonly Role[]; private: boolean; at?: string };
  const pageScreens = ["", "/frame", "/history", "/preview", "/settings"];
  const rules: Record<string, Rule> = {
    "/": inPublic,
    "/[[...path]]": { who: [], private: false, at: `/${page.slug}` },
    "/insights": inPublic,
    "/insights/[slug]": { ...inPublic, at: `/insights/${open.slug}` },
    "/documents": inPublic,
    "/documents/[slug]": { who: [], private: false, at: `/documents/${exclusive.slug}` },
    "/feed.xml": inPublic,
    "/latest.json": { ...inPublic, at: "/latest.json?kind=article&count=10" },
    "/robots.txt": inPublic,
    "/sitemap.xml": inPublic,
    "/login": { who: everyone.filter((role) => !investors.includes(role)), private: true },
    "/login/[...missing]": { ...nobody, at: "/login/no-such" },
    "/dev/components": { who: [], private: false },
    "/files/[[...missing]]": { ...nobody, at: "/files" },
    "/files/[id]": { ...nobody, at: `/files/${randomUUID()}` },
    "/portal": forInvestors,
    "/portal/account": forInvestors,
    "/portal/[...missing]": { ...nobody, at: "/portal/no-such" },
    "/portal/research/[slug]": { who: ["investor A"], private: true, at: `/portal/research/${exclusive.slug}` },
    "/admin": forStaff,
    "/admin/[...missing]": { ...nobody, at: "/admin/no-such" },
    "/admin/account": forStaff,
    // For whoever cannot log in. It says nothing about any account.
    "/admin/forgotten": { who: everyone, private: true },
    // Moved to the dashboard.
    "/admin/activity": nobody,
    "/admin/dashboard": forManagers,
    "/admin/dashboard/activity": forManagers,
    "/admin/dashboard/logins": forManagers,
    "/admin/media": forStaff,
    "/admin/menu": forStaff,
    "/admin/messages": forStaff,
    "/admin/pages": forStaff,
    "/admin/pages/new": forStaff,
    ...Object.fromEntries(pageScreens.map((end) => [`/admin/pages/[id]${end}`, { ...forStaff, at: `/admin/pages/${page.id}${end}` }])),
    "/admin/research": forStaff,
    "/admin/research/new": forStaff,
    ...Object.fromEntries(pageScreens.map((end) => [`/admin/research/[id]${end}`, { ...forStaff, at: `/admin/research/${draft.id}${end}` }])),
    "/admin/settings": forStaff,
    "/admin/staff": forManagers,
    "/admin/staff/new": forManagers,
    "/admin/staff/[id]": { ...forManagers, at: `/admin/staff/${people.employee.id}` },
    "/investors": forStaff,
    "/investors/[...missing]": { ...nobody, at: "/investors/no/such" },
    "/investors/new": forStaff,
    "/investors/copies": forStaff,
    "/investors/[id]": { ...forStaff, at: `/investors/${people.a.id}` },
    "/investors/research": forStaff,
    "/investors/research/new": forStaff,
    ...Object.fromEntries(pageScreens.map((end) => [`/investors/research/[id]${end}`, { ...forStaff, at: `/investors/research/${exclusive.id}${end}` }])),
  };
  /** These take requests and show nothing. Asking for them with GET is not allowed. */
  const handlers = ["/admin/images/request", "/admin/pages/request", "/admin/research/request", "/admin/research/upload",
    "/admin/settings/request", "/investors/research/request", "/investors/research/upload",
    "/investors/research/password", "/contact/request", "/count.json"];
  expect(patterns.filter((pattern) => !rules[pattern] && !handlers.includes(pattern))).toEqual([]);

  const all = { ...secret, "name of an investor": people.a.name, "contact of an investor": people.a.email, "name of an employee": people.employee.name };
  const mayRead = (role: Role, what: string, at: string) => {
    if (staff.includes(role)) return what !== "name of an employee" || role !== "employee" || managers.includes(role);
    if (role !== "investor A") return false;
    return at.startsWith("/portal") && (what === "exclusive" || what.endsWith("of an investor"));
  };

  const wrong: string[] = [];
  const shown: Record<string, string> = {};
  for (const role of roles) {
    for (const [pattern, rule] of Object.entries(rules)) {
      const at = rule.at ?? pattern;
      for (const [form, headers] of Object.entries(forms)) {
        const answer: APIResponse = await pages[role].request.get(at, { headers, maxRedirects: 0, timeout: 30_000 });
        const text = `${await answer.text()} ${JSON.stringify(answer.headers())}`;
        const said = `${role}, ${at}, ${form}: ${answer.status()}`;
        for (const [what, value] of Object.entries(all)) {
          if (text.includes(value) && !mayRead(role, what, at)) wrong.push(`${said} holds ${what}`);
        }
        if (rule.private) {
          if (!/no-store/.test(answer.headers()["cache-control"] ?? "")) wrong.push(`${said} may be stored`);
        }
        if (form !== "page") continue;
        const opened = answer.status() === 200 && /<h1|^(?!<!DOCTYPE)/.test(text) && !/<h1[^>]*>(Staff login|Enter your code)/.test(text);
        if (process.env.SHOW) shown[`${at} ${role}`] = `${answer.status()} ${/<h1[^>]*>([^<]*)/.exec(text)?.[1] ?? answer.headers().location ?? ""}`;
        const may = rule.who.includes(role);
        if (opened !== may) wrong.push(`${said}, ${may ? "should open" : "should not open"}`);
        // Search engines: nothing private and nothing that is missing.
        const isPage = /text\/html/.test(answer.headers()["content-type"] ?? "");
        if (isPage && answer.status() < 300 && (rule.private || !may) && !/<meta name="robots" content="noindex/.test(text)) wrong.push(`${said} may be listed by search engines`);
      }
    }
  }
  if (process.env.SHOW) console.log(JSON.stringify(shown, null, 1));
  expect(wrong).toEqual([]);
});

test("a private file opens for its readers only, however its address is written", async ({ browser }) => {
  test.setTimeout(300_000);
  const { people, pages } = await everybody(browser);
  const exclusive = await item("files", "selected", "published", secret.exclusive);
  readers(exclusive.id, people.a);
  const draft = await item("files-draft", "public", "draft", secret.draft);
  const later = await item("files-later", "public", "published", secret.draft, "now() + interval '1 day'");
  const open = await item("files-open", "public", "published", word("open"));
  const made = await askPassword(pages.owner, { do: "create", item: exclusive.id, file: exclusive.pdfId });
  expect(made.result).toBe("done");

  const ask = async (role: Role, at: string) => {
    const answer = await pages[role].request.get(at, { maxRedirects: 0 });
    return { status: answer.status(), to: answer.headers().location ?? "", text: (await answer.body()).toString("latin1") };
  };
  const expected = (role: Role): Record<string, boolean> => ({
    [exclusive.id]: role === "investor A" || staff.includes(role),
    [exclusive.imageId]: role === "investor A" || staff.includes(role),
    [exclusive.pdfId]: staff.includes(role),
    [draft.id]: false,
    [draft.imageId]: staff.includes(role),
    [draft.pdfId]: staff.includes(role),
    [later.imageId]: staff.includes(role),
    [open.id]: true,
    [open.imageId]: true,
    [open.pdfId]: staff.includes(role),
  });
  const seen: Record<string, Record<string, boolean>> = {};
  const wanted: Record<string, Record<string, boolean>> = {};
  const refusals = new Set<string>();
  for (const role of roles) {
    wanted[role] = expected(role);
    seen[role] = {};
    for (const id of Object.keys(expected(role))) {
      const answer = await ask(role, `/files/${id}`);
      // Staff open the item itself also before its date.
      const isCopy = role === "investor A" && id === exclusive.id;
      // An investor gets a locked copy and no link to the original.
      if (isCopy) expect([answer.status, answer.to, answer.text.includes(secret.exclusive)]).toEqual([200, "", false]);
      const opened = isCopy || answer.status === 302;
      seen[role][id] = id === draft.id && staff.includes(role) ? false : opened;
      if (!opened) refusals.add(`${answer.status} ${answer.text}`);
    }
  }
  expect(seen).toEqual(wanted);
  // A file that is not theirs, and one that never was, get the very same answer.
  const unknown = await ask("investor B", `/files/${randomUUID()}`);
  refusals.add(`${unknown.status} ${unknown.text}`);
  expect([...refusals]).toEqual(["404 Not found"]);

  // Other ways to write the same address.
  const { id } = exclusive;
  for (const at of [`/files/${id.toUpperCase()}`, `/files/${id}/`, `/files//${id}`, `/files/%7B${id}%7D`, `/files/${id}.pdf`, `/files/${id}%00`,
    `/files/${id}?as=${people.a.id}`, `/FILES/${id}`, `/files/..%2Ffiles%2F${id}`, `/login/../files/${id}`, `/files/${exclusive.pdf}`, `/files/${exclusive.image}`]) {
    for (const role of ["visitor", "investor B", "disabled", "staff without the code"] as const) {
      const answer = await pages[role].request.get(at, { maxRedirects: 3, failOnStatusCode: false });
      const body = (await answer.body()).toString("latin1");
      expect(body.startsWith("%PDF") || body.includes(secret.exclusive), `${role}, ${at}`).toBe(false);
      expect(answer.url(), `${role}, ${at}`).not.toContain("/storage/");
    }
  }

  // The storage service itself, without a link and with a link for another file.
  const { apiUrl } = localSupabase();
  const link = (await ask("investor A", `/files/${exclusive.imageId}`)).to;
  const staffLink = (await ask("owner", `/files/${id}`)).to;
  for (const one of [link, staffLink]) expect((await fetch(one)).status).toBe(200);
  const imageToken = new URL(link).searchParams.get("token") ?? "";
  const token = new URL(staffLink).searchParams.get("token") ?? "";
  for (const at of [
    `/storage/v1/object/private-pdfs/${exclusive.pdf}`,
    `/storage/v1/object/public/private-pdfs/${exclusive.pdf}`,
    `/storage/v1/object/authenticated/private-pdfs/${exclusive.pdf}`,
    `/storage/v1/object/sign/private-pdfs/${exclusive.pdf}`,
    `/storage/v1/object/sign/private-pdfs/${draft.pdf}?token=${token}`,
    `/storage/v1/object/sign/private-files/${exclusive.image}?token=${token}`,
    `/storage/v1/object/sign/private-pdfs/${exclusive.pdf}?token=${imageToken}`,
    `/storage/v1/object/sign/private-pdfs/${exclusive.pdf}?token=${token.slice(0, -3)}AAA`,
    `/storage/v1/object/sign/private-pdfs/x/../${draft.pdf}?token=${token}`,
    `/storage/v1/render/image/sign/private-files/${exclusive.image}?token=${token}`,
  ]) {
    const answer = await fetch(`${apiUrl}${at}`);
    expect(answer.ok, at.replace(/token=.*/, "…")).toBe(false);
  }

  // Taken away: the next click is refused, and the link from before ends within a minute.
  readers(id);
  expect((await ask("investor A", `/files/${id}`)).status).toBe(404);
  await new Promise((resolve) => setTimeout(resolve, 61_500));
  for (const one of [link, staffLink]) expect((await fetch(one)).ok).toBe(false);

  // Disabled while the portal is open.
  readers(id, people.a);
  expect((await ask("investor A", `/files/${id}`)).status).toBe(200);
  changeProfile(people.a.id, { status: "disabled" });
  expect((await ask("investor A", `/files/${id}`)).status).toBe(404);
  expect((await ask("investor A", `/portal/research/${exclusive.slug}`)).status).not.toBe(200);
  expect(queryRows(`select 1 from public.activity_log where actor = ${lit(people.b.id)}`)).toEqual([]);
});

test("a changed request reaches nothing, and nothing of it is kept for the next visitor", async ({ browser }) => {
  const visitor = await newVisitor(browser);
  const evil = "evil.example.com";
  for (const path of ["/", "/insights", "/login", "/sitemap.xml", "/feed.xml", "/robots.txt", "/admin/no-such", "/Admin/no-such"]) {
    for (const headers of [
      { "x-forwarded-host": evil }, { "x-forwarded-proto": "http", "x-forwarded-host": evil }, { forwarded: `host=${evil}` },
      { "x-original-url": "/admin/pages" }, { "x-rewrite-url": "/admin/pages" }, { "x-invoke-path": "/admin/pages" }, { "x-matched-path": "/admin/pages" },
      { "x-nextjs-data": "1" }, { "x-http-method-override": "DELETE" }, { "next-action": "0".repeat(42) },
    ] as Record<string, string>[]) {
      const answer = await visitor.request.get(path, { headers, maxRedirects: 0 });
      const text = `${await answer.text()} ${JSON.stringify(answer.headers())}`;
      expect(text, `${path} ${JSON.stringify(headers)}`).not.toContain(evil);
      expect(answer.status(), `${path} ${JSON.stringify(headers)}`).toBeLessThan(500);
    }
    expect(await (await visitor.request.get(path)).text(), path).not.toContain(evil);
  }
  for (const path of ["/", "/insights", "/login", "/admin", "/portal"]) {
    for (const method of ["POST", "PUT", "PATCH", "DELETE", "OPTIONS"]) {
      const answer = await visitor.request.fetch(path, { method, maxRedirects: 0, data: "{}" });
      expect(answer.status(), `${method} ${path}`).toBeLessThan(500);
    }
  }
  // The policy for scripts is on every page, however its address is written.
  for (const path of ["/", "/Admin", "/ADMIN/x", "/Login", "/PORTAL", "/Investors/x", "/fileS/x", "/%61dmin", "/%41dmin", "/%41DMIN/x", "/admin%2Fpages", "/no-such", "/a/b/c/d"]) {
    const answer = await visitor.request.get(path);
    expect.soft(answer.headers()["content-security-policy"] ?? "", path).toContain("object-src 'none'");
  }
});

test("a private address in capitals leads to the right one", async ({ browser }) => {
  const visitor = await newVisitor(browser);
  for (const [typed, right] of [["/Admin", "/admin"], ["/LOGIN?x=1", "/login?x=1"], ["/Portal/research/a-b", "/portal/research/a-b"], ["/Files/Aa", "/files/Aa"]] as const) {
    const answer = await visitor.request.get(typed, { maxRedirects: 0 });
    expect(answer.status(), typed).toBe(308);
    const to = new URL(answer.headers().location ?? "", "http://localhost:3000");
    expect(to.origin, typed).toBe("http://localhost:3000");
    expect(`${to.pathname}${to.search}`, typed).toBe(right);
  }
});
