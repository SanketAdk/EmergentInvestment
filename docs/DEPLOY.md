# Launch

Steps for Rabin. Nothing here has been done yet, and Claude does none of it: see section 9 of `docs/SPEC.md`. Do the steps in order. Labels in the dashboards may differ a little.

Never paste a key, a password or a database address into a chat, a commit or a screenshot. This file holds names only.

## 1. Before you start

1. Every automatic check passes on the commit that will be live: `npm run check`, `npm run test:access`, `npm run test:e2e`, one after the other.
2. The browser checklists are done.
3. The branches are merged into `main`, oldest first: `stage-6-research`, `stage-7-public-site`, `stage-8-review`, `stage-8b-roles`, `stage-8c-landing`, `stage-8d-hardening`, `stage-8e-map`. The checks on GitHub are green. Never merge `demo-tunnel`: it is only for a demo from a laptop.
4. Choose the Vercel plan. The free Hobby plan is only for personal or non-commercial use (section 4 of the [Terms](https://vercel.com/legal/terms)), and this is the site of a company. So plan for Pro: 20 dollars a month with one seat, on 1 January 2027. Look at the price again, and set a spending limit.
5. Decide who owns the two accounts. They belong to the company, so the owner opens them and lets you in. What follows from that:
   - **Vercel** deploys a commit only if its author belongs to the team. On Hobby the author must own the team, and nobody can work together on a private repository. On Pro the author must be a member. So the GitHub account that makes the commits must be connected to a Vercel account in the team ([source](https://vercel.com/docs/deployments/troubleshoot-project-collaboration)).
   - **Supabase** gives each person two active free projects, counted over every organization where they are owner or administrator. Paused ones do not count ([source](https://supabase.com/docs/guides/platform/billing-on-supabase)). The second project for the practice restore in step 7 needs one of them.
6. Have a password manager ready for: the database password, the secret key, the login secret, the Resend key.

## 2. Supabase

1. In the dashboard, make a new project: region Mumbai (`ap-south-1`), PostgreSQL 17. Let it make the database password, and save that.
2. Set every value in `docs/SUPABASE-SETTINGS.md`, also **Enable IP address forwarding**.
3. In a terminal, in this project:

   ```
   npx supabase login
   npx supabase link --project-ref <the id in the address of the dashboard>
   npx supabase db push --remote --dry-run
   ```

   The dry run lists every file in `supabase/migrations`, and nothing else. Without `--remote` these commands work on the local database.
4. If the list is right: `npx supabase db push --remote`. Then `npx supabase migration list --remote` shows each migration on both sides.
5. In the dashboard:
   - **Table editor**: every table says that RLS is on.
   - **Storage**: `private-files` and `private-pdfs` are private, `public-images` is public.
   - **Advisors > Security**: read each warning. Send Claude the text if one is not clear. It holds no secrets.

Never run `npm run db:seed` or `db reset` for this project. The seed is fake data.

## 3. Settings in Vercel

**The first deployment of a new project is always live**, also from another branch and also with `--target=preview`. This holds even if it fails, and again after all deployments were deleted ([source](https://vercel.com/docs/deployments/environments)). So do step 2 of this guide first, and connect the domain last. Until the site may be seen, set **Settings > Deployment Protection** to all deployments.

1. Make a project from the GitHub repository. Leave the build command as it is. Node comes from `package.json`.
2. **Settings > Functions > Region**: Mumbai (`bom1`), next to the database in `ap-south-1`. New projects start in Washington (`iad1`), and every click would cross the world twice. Hobby allows one region.
3. **Settings > Environment Variables**. Add each one for **Production** only. A preview then has no key and cannot reach the real data.

| Name | Where the value comes from | Secret |
|---|---|---|
| `SUPABASE_URL` | Supabase, the address of the project. Needed when building too | no |
| `SUPABASE_PUBLISHABLE_KEY` | Supabase, API keys, starts with `sb_publishable_` | no |
| `SUPABASE_SECRET_KEY` | Supabase, API keys, starts with `sb_secret_`. Not the old `service_role` key | yes |
| `LOGIN_THROTTLE_SECRET` | make a new one: `openssl rand -base64 32` | yes |
| `PDF_PASSWORD_KEY` | make a new one: `openssl rand -base64 32`. Keep it in the password manager, apart from the backups, and never change it | yes |
| `RESEND_API_KEY` | Resend, step 5. The site works without it | yes |
| `CONTACT_EMAIL_FROM` | an address on the domain, step 5 | no |
| `CONTACT_EMAIL_TO` | where you want to read the messages. Better not the address you sign in with | private |

Mark the secret ones as **Sensitive**. To check them, look that each name is there. You need not see a value again.

A change to a setting works only after a new deployment.

4. Deploy `main`. Open the address that Vercel gives: the home page and `/insights` load.

## 4. The domain at Namecheap

1. In Vercel, **Settings > Domains**: add `emergentinvestment.com` and `www.emergentinvestment.com`. Let `www` redirect to the one without.
2. Vercel shows the records it wants: an A record for the domain, and a CNAME for `www`. Use its values, not values from a guide.
3. At Namecheap: **Domain List > Manage > Advanced DNS**.
   - Delete the parking records: the `URL Redirect` for `@` and the CNAME for `www` to a parking page. Change nothing else.
   - Add an A record, host `@`, and a CNAME record, host `www`.
4. Wait until Vercel says that both are valid. It can take from minutes to a day. Vercel then makes the certificate by itself.

## 5. Email with Resend

1. Make an account and add the domain `emergentinvestment.com`. You only need sending, not receiving.
2. Resend shows a few records, TXT and MX. Copy them to **Advanced DNS** at Namecheap. Leave the domain out of the host: `send`, and not `send.emergentinvestment.com`.
3. The MX record is under **Mail Settings > Custom MX**. If email for the domain is already received or forwarded somewhere, stop here first: this choice would replace it.
4. When Resend says that the domain is verified, make an API key with **Sending access** only, for this domain only.
5. Put the three settings in Vercel and deploy again.
6. Send yourself a message with the form. It is at `/admin/messages` and in your mailbox. Press Reply: it goes to the visitor's address. If only the email is missing, look in the log of Vercel for "A message was saved, but its email".
7. Look at the limits of the free plan. When one is reached, messages are still saved.

## 6. The superadmin, then the owner

The script works on the project named in `.env.local`.

1. Keep a copy of your local `.env.local`. Put the hosted `SUPABASE_URL` and `SUPABASE_SECRET_KEY` in it.
2. Run `npm run superadmin:create`. It says REMOTE and asks for the address of the project. Choose a username that strangers cannot guess. An email is not needed.
3. Put the local values back at once.
4. Open `https://emergentinvestment.com/admin`, log in with the username and the temporary password, choose a new one, and register the authenticator.
5. Register a second authenticator under "Your account", on another device.
6. Under "Staff", add the owner and give them the temporary password in person. The owner or you add the employees, three at most.

If the superadmin or the owner has lost a password or every authenticator, run `npm run staff:reset` in the same way as above. The superadmin can also reset the owner under "Staff". Employees are always reset there.

## 7. Backups

The free plan of Supabase has none, and the daily ones of the paid plan hold the database only, **never the files** ([source](https://supabase.com/docs/guides/platform/backups)). So you make them: once a week, and before every migration. A backup holds investors' names, contacts, logins and research. Keep it encrypted, outside this repository, in two places.

1. Make an empty folder outside the repository, with the date as its name, and run in this project:

   ```
   B=/path/to/that/folder
   npx supabase db dump --remote --role-only -f "$B/roles.sql"
   npx supabase db dump --remote -f "$B/schema.sql"
   npx supabase db dump --remote --data-only --use-copy -x storage.buckets_vectors -x storage.vector_indexes -f "$B/data.sql"
   npx supabase storage cp -r --remote --experimental ss:///private-files "$B/private-files"
   npx supabase storage cp -r --remote --experimental ss:///private-pdfs "$B/private-pdfs"
   npx supabase storage cp -r --remote --experimental ss:///public-images "$B/public-images"
   ```

2. Check it: no command ended with an error, no file is empty, `data.sql` has the line `COPY "public"."publications"`, and each folder has as many files as the dashboard shows. If one file cannot be read, the copy of that folder **stops there** and leaves an empty file: find out why, and do not count it as a backup. On a laptop that lost its power, a record may stay without its file. The site removes such a record by itself when nothing uses it, a day later, with the next image or PDF that is added.
3. Also note the commit that was live, `git rev-parse HEAD`. The restore needs the migrations of that commit.

A backup that was never restored is only a hope. Before launch, prove once that it works:

1. Make a second, empty Supabase project. Set it up as in step 2 of this file, with the migrations of the noted commit. `schema.sql` is not used for this: it leaves out the rules on `storage.objects` and the list of migrations.
2. Make a file `clear.sql`. It empties what the migrations filled, so that the backup fits. **It deletes everything in the project it runs on.**

   ```sql
   set session_replication_role = replica;
   do $$
   declare t record;
   begin
     for t in select format('%I.%I', schemaname, tablename) as name
              from pg_tables where schemaname in ('public', 'private') loop
       execute 'delete from ' || t.name;
     end loop;
   end $$;
   delete from storage.buckets;
   ```

3. Read the database address of the NEW project from its dashboard, and check twice that its id is not the live one. Then:

   ```
   read -rs NEW_DB
   psql "$NEW_DB" --single-transaction -v ON_ERROR_STOP=1 -f "$B/roles.sql" -f clear.sql -c "set session_replication_role = replica" -f "$B/data.sql"
   ```

   It is one step: with an error, nothing is changed.
4. Link the command line to the new project, and put the files back: `npx supabase storage cp -r --remote --experimental "$B/private-files" ss:///`, and the same for `private-pdfs` and `public-images`. Link it to the live project again afterwards.
5. Compare the numbers of rows, open one PDF and log in. Then delete the second project.

Practised on 30 December 2026 with a throwaway project on this computer: all tables, rules, functions and files came back the same. Not tried yet with a hosted project, where `psql` may be refused some of these rights. Then ask before going on.

Practised again on 2 January 2027 in a shorter way, for this computer only: `pg_dump -Fc` of the local database, restored with `pg_restore` into a second, empty database beside the real one. All 27 tables had the same rows and the same content.

## 8. The pause of the free plan

Supabase pauses a free project that has too little database activity for about 7 days. It sends an email about a week before. A paused project makes the whole research library, the portal and the login unavailable. It can be resumed in the dashboard for up to a year, and not after that ([source](https://supabase.com/docs/guides/platform/free-project-pausing)).

- The home page is stored, so visits to it do not count as activity. `/feed.xml` reads the database on every visit.
- Set up a free monitor of your choice that opens `https://emergentinvestment.com/feed.xml` once an hour. It also tells you when the site is down.
- Or pay for Supabase Pro. That has no pause, and daily backups that are kept for 7 days.
- The emails go to the address of the Supabase account. Read it.

## 9. Going back to an older version

1. In Vercel, on the project's overview, choose **Instant Rollback**. On the Hobby plan it goes back to the previous deployment only. It takes seconds.
2. It does not change the database, and settings of the old deployment come back with it.
3. After a rollback Vercel no longer puts new deployments live by itself. When the fix is ready, deploy it, and promote it or undo the rollback.
4. Undo a change to the database with a new migration, never by editing an old one. Migrations are written so that the version before them still works.
5. For lost content: every page and item has its history in the editor. A backup is the last resort.

## 10. Last check before you tell anybody

First, with the hosted `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` in `.env.local` for a moment, as in step 6: `npm run launch:check`. It only reads, as a visitor. It lists texts that still say PLACEHOLDER, SAMPLE or TEST, broken menu links, missing settings, and "Disclaimer" or "Privacy" that are not published.

Then on the real address, on a computer and on a phone:

1. `https://www.emergentinvestment.com` and `http://emergentinvestment.com` lead to `https://emergentinvestment.com`.
2. The home page, `/insights`, `/documents`, `/login`, `/sitemap.xml` and an address that does not exist look right.
3. The menu, the map link, the phone, the email and the social links are yours.
4. "Disclaimer" and "Privacy" have their real text and are linked in the footer.
5. A message from the form arrives in both places. Delete it.
6. The owner logs in to `/admin` and `/investors`, with the code.
7. Make a test investor and an exclusive article for that investor only. The investor reads it. In a private window, its address and its image give "Page not found". It is not in `/insights`, `/feed.xml` or `/sitemap.xml`.
8. Disable the test investor: the next click shows the login. Delete the investor and the article.
9. On a phone with a slow connection, download a PDF of about 40 MB.
10. On an iPhone, in Safari: swipe the slides of the home page, log in, and download a PDF.
11. A backup was made and restored once.
12. The log of Vercel shows no errors.
