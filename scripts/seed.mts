// Fills the LOCAL database with obviously fake people and research.
// Safe to run again: it replaces its own sample data and touches nothing else.
import { randomUUID } from "node:crypto";
import { adminClient, insertProfile, lit, queryRows, randomPassword, runSql } from "./local-supabase.mts";
import { samplePdf } from "./sample-pdf.mts";

type Person = {
  name: string;
  role: "superadmin" | "owner" | "employee" | "investor";
  username?: string;
  email: string | null;
  phone: string | null;
  mustChange: boolean;
};

const people: Person[] = [
  { name: "Sample Superadmin", role: "superadmin", username: "sample.superadmin", email: null, phone: null, mustChange: false },
  { name: "Sample Employee", role: "employee", username: "sample.employee", email: null, phone: null, mustChange: false },
  { name: "Sample Owner", role: "owner", email: "owner@example.com", phone: null, mustChange: false },
  { name: "Sample Investor One", role: "investor", email: "one@example.com", phone: null, mustChange: false },
  { name: "Sample Investor Two", role: "investor", email: null, phone: "+9770000000002", mustChange: false },
  { name: "Sample Investor Three", role: "investor", email: "three@example.com", phone: "+9770000000003", mustChange: true },
];

const body = JSON.stringify({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text: "This is sample text, not research." }] }],
});

const admin = adminClient();

const oldFiles = queryRows<{ path: string }>(`
  select f.path from public.pdf_files f
  join public.publications p on p.id = f.publication_id where p.slug like 'sample-%'
`).map(({ path }) => path);
if (oldFiles.length > 0) {
  const { error } = await admin.storage.from("private-pdfs").remove(oldFiles);
  if (error) throw error;
}

runSql(`
  delete from public.pdf_files where publication_id in (
    select id from public.publications where slug like 'sample-%'
  );
  delete from public.publications where slug like 'sample-%';
  delete from auth.users where raw_app_meta_data ? 'sample_data';
`);

const ids = new Map<string, string>();

for (const person of people) {
  const id = randomUUID();
  const password = randomPassword();
  // People sign in to Auth with an internal address. The first owner keeps their own.
  const loginEmail =
    person.role === "owner" && person.email ? person.email : `${id}@logins.emergentinvestment.com`;
  const created = await admin.auth.admin.createUser({
    id,
    email: loginEmail,
    password,
    email_confirm: true,
    app_metadata: { sample_data: true },
  });
  if (created.error) throw created.error;
  insertProfile({ ...person, id });
  ids.set(person.name, id);
  console.log(`${person.name}: ${person.username ?? person.email ?? person.phone}  password: ${password}`);
}

const owner = lit(ids.get("Sample Owner") ?? null);
const investorOne = lit(ids.get("Sample Investor One") ?? null);

const pdf = samplePdf("Sample document, not research");
const pdfId = randomUUID();
const pdfPath = `${randomUUID()}.pdf`;
const uploaded = await admin.storage
  .from("private-pdfs")
  .upload(pdfPath, pdf, { contentType: "application/pdf" });
if (uploaded.error) throw uploaded.error;

runSql(`
  insert into public.publications
    (slug, kind, visibility, status, title, summary, body, category, published_at, created_by)
  values
    ('sample-public', 'article', 'public', 'published', 'Sample public article', 'Sample summary.', ${lit(body)}, 'Sample', now() - interval '3 days', ${owner}),
    ('sample-investors', 'article', 'investors', 'published', 'Sample article for all investors', 'Sample summary.', ${lit(body)}, 'Sample', now() - interval '2 days', ${owner}),
    ('sample-selected', 'article', 'selected', 'published', 'Sample article for Investor One', 'Sample summary.', ${lit(body)}, 'Sample', now() - interval '1 day', ${owner}),
    ('sample-draft', 'article', 'public', 'draft', 'Sample draft', 'Sample summary.', ${lit(body)}, 'Sample', null, ${owner}),
    ('sample-future', 'article', 'public', 'published', 'Sample article dated in the future', 'Sample summary.', ${lit(body)}, 'Sample', now() + interval '30 days', ${owner});

  insert into public.publication_access (publication_id, investor_id, granted_by)
  select id, ${investorOne}, ${owner} from public.publications where slug = 'sample-selected';

  with item as (
    insert into public.publications
      (slug, kind, visibility, status, title, summary, file_path, category, published_at, created_by)
    values ('sample-document', 'document', 'public', 'published', 'Sample public document',
      'Sample summary.', ${lit(pdfPath)}, 'Sample', now() - interval '4 days', ${owner})
    returning id
  )
  insert into public.pdf_files (id, publication_id, path, name, size_bytes)
  select ${lit(pdfId)}, id, ${lit(pdfPath)}, 'sample.pdf', ${pdf.length} from item;

  -- What the editor opens.
  insert into public.revisions (publication_id, number, content, saved_by, published_at)
  select p.id, 1, jsonb_build_object(
      'title', p.title, 'summary', p.summary, 'category', p.category, 'tags', '[]'::jsonb,
      'date', coalesce(to_char(p.published_at at time zone 'Asia/Kathmandu', 'YYYY-MM-DD'), ''),
      'cover', null, 'titleNe', '', 'summaryNe', '', 'body', p.body, 'bodyNe', null,
      'fileId', f.id
    ), ${owner}, case when p.status = 'published' then now() end
  from public.publications p left join public.pdf_files f on f.publication_id = p.id
  where p.slug like 'sample-%';
`);

console.log("\nLocal sample data only. These passwords are not stored anywhere else.");
