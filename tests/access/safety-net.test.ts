import { expect, test } from "vitest";
import { queryRows, requireLocal } from "../../scripts/local-supabase.mts";

// If one of these fails after a new table, column or function, read the
// database-change skill first. Change the list only when the access is intended.

const roles = "('anon', 'authenticated', 'service_role')";

// created_by is left out. Nobody may insert or update: only the functions below do.
const publicationRead = [
  "id", "slug", "kind", "visibility", "status", "title", "summary", "body", "file_path", "category",
  "tags", "title_ne", "summary_ne", "body_ne", "published_at", "created_at", "updated_at",
  "cover", "image_ids",
];
const pdfAdd = ["publication_id", "path", "name", "size_bytes"];

const pageChange = ["slug", "hidden", "in_menu"];
const mediaVisitor = [
  "id", "path", "alt", "decorative", "mime_type", "width", "height", "visibility",
];
const mediaAdd = ["path", "alt", "decorative", "mime_type", "width", "height", "publication_id"];
const mediaEdit = ["alt", "decorative", "visibility", "publication_id"];

const columns = (role: string, action: string, table: string, names: string[]) =>
  names.map((name) => `${role} ${action} ${table}.${name}`);

test("every table has Row Level Security", () => {
  const open = queryRows(`
    select n.nspname || '.' || c.relname as name
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname in ('public', 'private') and c.relkind in ('r', 'p') and not c.relrowsecurity
  `);
  expect(open).toEqual([]);
});

test("there are no views, which could step around it", () => {
  const views = queryRows(`
    select n.nspname || '.' || c.relname as name
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname in ('public', 'private') and c.relkind in ('v', 'm', 'f')
  `);
  expect(views).toEqual([]);
});

test("whole-table grants are exactly these", () => {
  const rows = queryRows<{ line: string }>(`
    select coalesce(r.rolname, 'everyone') || ' ' || a.privilege_type || ' '
      || n.nspname || '.' || c.relname as line
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    cross join lateral aclexplode(c.relacl) a
    left join pg_roles r on r.oid = a.grantee
    where n.nspname in ('public', 'private')
      and c.relkind in ('r', 'p', 'v', 'm', 'f', 'S')
      and (a.grantee = 0 or r.rolname in ${roles})
  `);
  expect(rows.map((row) => row.line).sort()).toEqual(
    [
      "authenticated SELECT public.profiles",
      "service_role SELECT public.profiles",
      "service_role INSERT public.profiles",
      "service_role UPDATE public.profiles",
      "service_role DELETE public.profiles",
      "authenticated DELETE public.publications",
      "authenticated SELECT public.publication_access",
      "authenticated DELETE public.publication_access",
      "authenticated SELECT public.activity_log",
      "service_role SELECT public.activity_log",
      "anon SELECT public.pages",
      "authenticated SELECT public.pages",
      "authenticated DELETE public.pages",
      "authenticated SELECT public.revisions",
      "authenticated SELECT public.media",
      "authenticated DELETE public.media",
      "authenticated SELECT public.messages",
      "authenticated DELETE public.messages",
      "authenticated SELECT public.pdf_files",
      "authenticated DELETE public.pdf_files",
      "anon SELECT public.site_settings",
      "authenticated SELECT public.site_settings",
    ].sort(),
  );
});

test("column grants are exactly these", () => {
  const rows = queryRows<{ line: string }>(`
    select coalesce(r.rolname, 'everyone') || ' ' || a.privilege_type || ' '
      || c.relname || '.' || t.attname as line
    from pg_attribute t
    join pg_class c on c.oid = t.attrelid
    join pg_namespace n on n.oid = c.relnamespace
    cross join lateral aclexplode(t.attacl) a
    left join pg_roles r on r.oid = a.grantee
    where n.nspname in ('public', 'private') and (a.grantee = 0 or r.rolname in ${roles})
  `);
  expect(rows.map((row) => row.line).sort()).toEqual(
    [
      ...columns("anon", "SELECT", "publications", publicationRead),
      ...columns("authenticated", "SELECT", "publications", publicationRead),
      ...columns("authenticated", "INSERT", "pdf_files", pdfAdd),
      ...columns("authenticated", "INSERT", "publication_access", ["publication_id", "investor_id"]),
      ...columns("authenticated", "INSERT", "activity_log", ["action", "target_id", "target_label"]),
      ...columns("authenticated", "UPDATE", "pages", pageChange),
      ...columns("anon", "SELECT", "media", mediaVisitor),
      ...columns("authenticated", "INSERT", "media", mediaAdd),
      ...columns("authenticated", "UPDATE", "media", mediaEdit),
      ...columns("authenticated", "UPDATE", "site_settings", ["value"]),
      ...columns("service_role", "INSERT", "activity_log", ["actor", "action", "target_id", "target_label"]),
    ].sort(),
  );
});

test("our functions can be run by exactly these roles", () => {
  const rows = queryRows<{ line: string }>(`
    select r.rolname || ' ' || n.nspname || '.' || p.proname as line
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    cross join pg_roles r
    where n.nspname in ('public', 'private')
      and p.proowner = 'postgres'::regrole
      and r.rolname in ${roles}
      and has_function_privilege(r.oid, p.oid, 'execute')
  `);
  expect(rows.map((row) => row.line).sort()).toEqual(
    [
      "authenticated private.is_owner",
      "authenticated private.is_active_investor",
      "authenticated private.has_live_session",
      "authenticated private.has_grant",
      "authenticated private.is_exclusive_image",
      "authenticated public.create_page",
      "authenticated public.save_page_draft",
      "authenticated public.publish_page",
      "authenticated public.unpublish_page",
      "authenticated public.save_menu",
      "authenticated public.create_publication",
      "authenticated public.save_publication_draft",
      "authenticated public.publish_publication",
      "authenticated public.unpublish_publication",
      "authenticated public.set_publication_address",
      "authenticated public.set_publication_readers",
      "authenticated public.exclusive_image_uses",
      "authenticated public.move_publication",
      "authenticated public.storage_used",
      "authenticated public.image_uses",
      "anon public.send_message",
      "service_role public.end_sessions",
      "service_role public.begin_login_attempt",
      "service_role public.clear_login_attempts",
    ].sort(),
  );
});

test("our tables are guarded by exactly these policies", () => {
  const rows = queryRows<{ line: string }>(`
    select tablename || ' ' || cmd || ' ' || array_to_string(roles, ',') || ': ' || policyname as line
    from pg_policies where schemaname in ('public', 'private')
  `);
  expect(rows.map((row) => row.line).sort()).toEqual(
    [
      "activity_log INSERT authenticated: The owner adds to the log under their own name",
      "activity_log SELECT authenticated: The owner reads the log",
      "media DELETE authenticated: The owner deletes images",
      "media INSERT authenticated: The owner adds images",
      "media SELECT anon,authenticated: Anyone reads public images",
      "media SELECT anon,authenticated: Readers see the images of items they can read",
      "media SELECT authenticated: The owner reads all images",
      "media UPDATE authenticated: The owner edits images",
      "messages DELETE authenticated: The owner deletes messages",
      "messages SELECT authenticated: The owner reads messages",
      "pages DELETE authenticated: The owner deletes any page but the home page",
      "pages SELECT anon,authenticated: Anyone reads live pages",
      "pages SELECT authenticated: The owner reads all pages",
      "pages UPDATE authenticated: The owner changes any page but the home page",
      "pdf_files DELETE authenticated: The owner deletes PDF files",
      "pdf_files INSERT authenticated: The owner adds PDF files",
      "pdf_files SELECT authenticated: The owner reads PDF files",
      "profiles SELECT authenticated: People read their own profile",
      "profiles SELECT authenticated: The owner reads all profiles",
      "publication_access DELETE authenticated: The owner removes grants",
      "publication_access INSERT authenticated: The owner adds grants",
      "publication_access SELECT authenticated: The owner reads grants",
      "publications DELETE authenticated: The owner deletes items",
      "publications SELECT anon,authenticated: Anyone reads public items",
      "publications SELECT authenticated: Investors read items for all investors",
      "publications SELECT authenticated: Investors read items granted to them",
      "publications SELECT authenticated: The owner reads all items",
      "revisions SELECT authenticated: The owner reads saved versions",
      "site_settings SELECT anon,authenticated: Anyone reads the public groups",
      "site_settings SELECT authenticated: Investors read the portal group",
      "site_settings SELECT authenticated: The owner reads all groups",
      "site_settings UPDATE authenticated: The owner edits settings",
    ].sort(),
  );
});

test("no function of ours can be led to a table of someone else", () => {
  const rows = queryRows(`
    select n.nspname || '.' || p.proname as name
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'private') and p.proowner = 'postgres'::regrole
      and not coalesce('search_path=""' = any (p.proconfig), false)
  `);
  expect(rows).toEqual([]);
});

test("files are guarded by exactly these policies", () => {
  const rows = queryRows<{ line: string }>(`
    select cmd || ' ' || array_to_string(roles, ',') || ': ' || policyname as line
    from pg_policies where schemaname = 'storage' and tablename = 'objects'
  `);
  expect(rows.map((row) => row.line).sort()).toEqual([
    "DELETE authenticated: The owner deletes files",
    "INSERT authenticated: The owner adds files",
    "SELECT anon,authenticated: Readers open the files of items they can read",
    "SELECT authenticated: The owner reads files",
  ]);
  expect(queryRows("select id, public from storage.buckets order by id")).toEqual([
    { id: "private-files", public: false },
    { id: "private-pdfs", public: false },
    { id: "public-images", public: true },
  ]);
});

test("these tools refuse an address that is not on this computer", () => {
  expect(() => requireLocal("https://project.example.com")).toThrow("Refused");
  expect(() => requireLocal("postgresql://postgres:x@db.example.com:5432/postgres")).toThrow("Refused");
  expect(requireLocal("http://127.0.0.1:54321")).toBe("http://127.0.0.1:54321");
});
