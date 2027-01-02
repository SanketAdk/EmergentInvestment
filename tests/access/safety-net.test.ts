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
const pdfAdd = ["publication_id", "path", "name", "size_bytes", "copy_tried_at"];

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
      "authenticated DELETE public.publications",
      "authenticated SELECT public.publication_access",
      "authenticated DELETE public.publication_access",
      "authenticated SELECT public.activity_log",
      "authenticated SELECT public.item_people",
      "authenticated SELECT public.login_records",
      "authenticated SELECT public.login_overflow",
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
      ...columns("authenticated", "UPDATE", "pdf_files", ["copy_tried_at"]),
      ...columns("authenticated", "INSERT", "publication_access", ["publication_id", "investor_id"]),
      ...columns("authenticated", "UPDATE", "pages", pageChange),
      ...columns("anon", "SELECT", "media", mediaVisitor),
      ...columns("authenticated", "INSERT", "media", mediaAdd),
      ...columns("authenticated", "UPDATE", "media", mediaEdit),
      ...columns("authenticated", "UPDATE", "site_settings", ["value"]),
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
      "authenticated private.is_staff",
      "authenticated private.is_manager",
      "authenticated private.is_active_investor",
      "authenticated private.has_live_session",
      "authenticated private.has_grant",
      "authenticated private.is_exclusive_image",
      "authenticated private.begin_pdf_copy",
      "authenticated public.start_pdf_copy",
      "authenticated public.create_pdf_password",
      "authenticated public.has_pdf_password",
      "authenticated public.read_pdf_password",
      "authenticated public.change_pdf_password",
      "authenticated public.find_pdf_copy",
      "service_role public.take_pdf_copy",
      "service_role public.finish_pdf_copy",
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
      "anon public.record_visit",
      "anon public.record_download",
      "authenticated public.traffic_report",
      "service_role public.record_login",
      "authenticated public.add_investor",
      "authenticated public.edit_investor",
      "authenticated public.add_staff",
      "authenticated public.edit_staff",
      "authenticated public.set_account_status",
      "authenticated public.begin_reset",
      "authenticated public.finish_reset",
      "authenticated public.delete_account",
      "authenticated public.hand_over_ownership",
      "authenticated public.record_unfinished_reset",
      "authenticated public.record_own_change",
      "authenticated public.record_file_opened",
      "authenticated public.is_email_confirmed",
      "authenticated public.start_email_change",
      "authenticated public.finish_email_change",
      "service_role public.note_identity_checked",
      "service_role public.start_recovery",
      "service_role public.guess_recovery",
      "service_role public.use_recovery",
      "service_role public.finish_recovery",
      "service_role public.find_login",
      "service_role public.password_was_changed",
      "service_role public.create_superadmin",
      "service_role public.reset_manager",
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
      "activity_log SELECT authenticated: Managers read the log",
      "item_people SELECT authenticated: Managers read who made and published an item",
      "login_overflow SELECT authenticated: Managers read how many more failed",
      "login_records SELECT authenticated: Managers read the logins",
      "media DELETE authenticated: Staff delete images",
      "media INSERT authenticated: Staff add images",
      "media SELECT anon,authenticated: Anyone reads public images",
      "media SELECT anon,authenticated: Readers see the images of items they can read",
      "media SELECT authenticated: Staff read all images",
      "media UPDATE authenticated: Staff edit images",
      "messages DELETE authenticated: Staff delete messages",
      "messages SELECT authenticated: Staff read messages",
      "pages DELETE authenticated: Staff delete any page but the home page",
      "pages SELECT anon,authenticated: Anyone reads live pages",
      "pages SELECT authenticated: Staff read all pages",
      "pages UPDATE authenticated: Staff change any page but the home page",
      "pdf_files DELETE authenticated: Staff delete PDF files",
      "pdf_files INSERT authenticated: Staff add PDF files",
      "pdf_files SELECT authenticated: Staff read PDF files",
      "pdf_files UPDATE authenticated: Staff note that a PDF can be copied",
      "profiles SELECT authenticated: People read their own profile",
      "profiles SELECT authenticated: Managers read all profiles",
      "profiles SELECT authenticated: Staff read investors",
      "publication_access DELETE authenticated: Staff remove grants",
      "publication_access INSERT authenticated: Staff add grants",
      "publication_access SELECT authenticated: Staff read grants",
      "publications DELETE authenticated: Staff delete items",
      "publications SELECT anon,authenticated: Anyone reads public items",
      "publications SELECT authenticated: Investors read items for all investors",
      "publications SELECT authenticated: Investors read items granted to them",
      "publications SELECT authenticated: Staff read all items",
      "revisions SELECT authenticated: Staff read saved versions",
      "site_settings SELECT anon,authenticated: Anyone reads the public groups",
      "site_settings SELECT authenticated: Investors read the portal group",
      "site_settings SELECT authenticated: Staff read all groups",
      "site_settings UPDATE authenticated: Staff edit settings",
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
    "DELETE authenticated: Staff delete files",
    "INSERT authenticated: Staff add files",
    "SELECT anon,authenticated: Readers open the files of items they can read",
    "SELECT authenticated: Staff read files",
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
