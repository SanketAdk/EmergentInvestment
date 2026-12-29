// Fills the LOCAL database with obviously fake people and research.
// Safe to run again: it replaces its own sample data and touches nothing else.
import { randomUUID } from "node:crypto";
import { adminClient, lit, randomPassword, runSql } from "./local-supabase.mts";

type Person = {
  name: string;
  role: "owner" | "investor";
  email: string | null;
  phone: string | null;
  mustChange: boolean;
};

const people: Person[] = [
  { name: "Sample Owner", role: "owner", email: "owner@example.com", phone: null, mustChange: false },
  { name: "Sample Investor One", role: "investor", email: "one@example.com", phone: null, mustChange: false },
  { name: "Sample Investor Two", role: "investor", email: null, phone: "+9770000000002", mustChange: false },
  { name: "Sample Investor Three", role: "investor", email: "three@example.com", phone: "+9770000000003", mustChange: true },
];

const body = JSON.stringify({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text: "This is sample text, not research." }] }],
});

runSql(`
  delete from public.publications where slug like 'sample-%';
  delete from auth.users where raw_app_meta_data ? 'sample_data';
`);

const admin = adminClient();
const ids = new Map<string, string>();

for (const person of people) {
  const id = randomUUID();
  const password = randomPassword();
  // Investors sign in to Auth with an internal address. The owner keeps their own.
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
  const { error } = await admin.from("profiles").insert({
    id,
    role: person.role,
    full_name: person.name,
    email: person.email,
    phone: person.phone,
    must_change_password: person.mustChange,
  });
  if (error) throw error;
  ids.set(person.name, id);
  console.log(`${person.name}: ${person.email ?? person.phone}  password: ${password}`);
}

const owner = lit(ids.get("Sample Owner") ?? null);
const investorOne = lit(ids.get("Sample Investor One") ?? null);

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
`);

console.log("\nLocal sample data only. These passwords are not stored anywhere else.");
