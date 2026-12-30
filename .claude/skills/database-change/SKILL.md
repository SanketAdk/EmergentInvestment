---
name: database-change
description: Safe steps for changing the Supabase PostgreSQL database, including migrations, Row Level Security, grants, access tests and generated types. Use for any table, column, index, policy, grant, function, trigger or storage bucket change, however small.
---

# Database change

Read sections 5 and 10 of `docs/SPEC.md` first. Show Rabin the schema and policies, and wait for approval, before creating anything.

## Steps

1. Create a new migration file with the Supabase CLI. Never edit one that has been applied; fix it with another migration.
2. In the same migration as the table:
   - enable Row Level Security;
   - revoke the default grants, then grant each role only what it needs;
   - write one policy per role and action, with `with check` on writes;
   - on `publications`, grant column by column: `created_by` is hidden. Every new column needs its own grant, or nobody can read or write it;
   - index every foreign key and every column a policy filters on.
3. Put helper functions in the `private` schema, which the API does not expose. Set `search_path = ''` and write full names such as `public.profiles`. Use `security definer` only when needed, and revoke execute from `public`.
   If staff change the table, add a trigger that writes the activity record, as in `20261230210000_activity_record.sql`, and words for its actions in `src/lib/activity/labels.ts`.
4. For a storage bucket, write policies on `storage.objects` that match the rules for the item the file belongs to. File links are signed as the current user, so these policies matter. The only public bucket is the one for images on public pages; PDFs, images in research and images in drafts never go there.
5. Update the access test matrix: every kind of person against every kind of item, by exact list and not by count. Include the refused writes.
6. Update the exact lists in `tests/access/safety-net.test.ts` when a grant or function is meant to change.
7. Give Rabin the commands: `npx supabase migration up`, which keeps the local data (`npm run db:reset` deletes it, so only if Rabin agrees), `npm run test:access`, then `npm run db:types`.

## Rules

- Local database only. Never link, push to or reset a remote project. Rabin applies remote migrations, from a checklist you give.
- Never `select *` on `publications`, not even as staff: it asks for `created_by` and is refused. List the columns.
- The secret key has no access to `publications` or `publication_access`. Do not grant it any.
- Roles come from `profiles`, never from user metadata.
- Drafts never share a row with live content. Row Level Security works on whole rows.
- An exclusive item's title must not appear in any list for someone who cannot read it.
- Seed data is obviously fake.
