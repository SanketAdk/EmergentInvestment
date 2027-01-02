# Emergent Investment

@AGENTS.md

A website for a small, early-stage investment research company in Kathmandu, Nepal. It publishes research to the public and exclusive research to investors. It is a research library, not a financial platform: no payments, trading, portfolios, market data or calculations, and no buy or sell recommendations. Keep the engineering small: one Next.js app, one Supabase project. The one thing never simplified is access control: exclusive research must not reach anyone it was not opened to.

- Full decisions: `docs/SPEC.md`. Read the relevant section before planning work.
- Launch, backups, rollback: `docs/DEPLOY.md`.
- What is tested and how: `docs/TEST-PLAN.md`.
- Stages and status: `docs/ROADMAP.md`. Work only on the stage Rabin asks for.
- Rabin is responsible for all development and approves plans.

## Stack

- Next.js App Router, React, TypeScript strict, Tailwind CSS, Zod, Vitest, Playwright
- Node 26 and npm, never pnpm
- Supabase for PostgreSQL, Auth and Storage
- Our own CMS. No Sanity, Payload or other CMS
- Tiptap (open source packages only) for rich text; Lucide for icons
- `three` only for the moving scene of the home page, in `src/components/hero/scene.ts`
- React Hook Form only for the section editor; shadcn/ui only for admin forms and tables
- Ask before adding any other dependency

## Areas

| Area | For | Address |
|---|---|---|
| Public site | everyone | `/` |
| Investor portal | investors | `/login`, then `/portal` |
| Site management | staff | `/admin` |
| Investor management | staff | `/investors` |

Staff are the superadmin, the owner and up to three employees. Managers are the superadmin and the owner: only they open `/admin/staff` and `/admin/dashboard`. `/investors` belongs to the STAFF; investors never use it. Nothing public links to `/admin` or `/investors`.

## Security rules

1. The database decides. RLS on every table, no access unless a policy grants it. The server checks too. Hiding a button is never protection.
2. Roles live in `profiles`, never in user metadata.
3. The browser never talks to Supabase Auth or the database. Both keys are server-only: no `NEXT_PUBLIC_` key. Cookies are httpOnly, secure, sameSite lax. From browser to Supabase go only signed file links, signed uploads by staff, and images from the public image bucket. The CSP allows only that Supabase address, for images everywhere and for uploads in `/admin` and `/investors`.
4. The secret key lives in one server-only module and is used only after the caller is confirmed as staff, or as a manager for staff accounts. It cannot write to `profiles`: accounts change only through database functions that run as the signed-in person and compare both roles. Exceptions: login lookup and throttling, and noting a login for the dashboard; checking a password and refreshing a session, only to forward the visitor's address; making one marked copy of an exclusive PDF that the database has allowed the investor a moment before; any signed-in user changing their own password (own account only, after the current password is checked, and after the code if a member of staff has an authenticator registered); giving staff who have forgotten their password a code by email, and setting the new one after Supabase Auth has accepted that code (the database decides who may, and where the code goes); two command-line scripts, to create the superadmin and to reset the superadmin or the owner.
5. Every server action and route handler checks the caller itself, validates input with Zod and returns only what the screen needs.
6. Private pages are never cached. Public pages are cached and refreshed on publish, except public research (`/insights`, `/documents`), which is made on every visit.
7. PDFs, public ones included, and images in research or in drafts live in private buckets. They open only through `/files/[id]`: look up and sign as the current user, redirect to a 60-second link, otherwise 404. An exclusive PDF is different: an investor never gets a link to the original, only a copy with their name on it, locked with a password and made in memory. PDFs are always sent as a download, named after the title: SPEC section 11 says why.
8. Neither a PDF viewer nor a locked, marked copy is copy protection. Never claim it is.
9. This repository is PUBLIC. Never commit secrets, `.env` files, the Word document, `.private/`, real investor names, contacts or numbers of clients, exclusive research, or database dumps. Test data is obviously fake.

## Commands

```
npm run dev | build | start
npm run check        typecheck, lint, unit tests, build
npm run lint | typecheck | test
npm run test:e2e     against the last build. Needs local Supabase
npm run test:access  who can read what. Needs local Supabase
npm run db:start | db:stop
npm run db:reset     from zero, applies every migration
npm run db:seed      obviously fake people and research
npm run db:types     regenerates src/lib/database.types.ts
npm run superadmin:create creates the superadmin, in the project of .env.local
npm run launch:check looks at the site of .env.local as a visitor: leftover texts, menu, legal pages. Read-only
npm run staff:reset  a lost password or authenticator of the superadmin or owner
```

`db:start` runs:

```
supabase start -x studio,imgproxy,realtime,edge-runtime,logflare,vector,postgres-meta,mailpit
```

That starts only the services we need: database, Auth, Storage, data API and gateway. The CLI is a dev dependency, version 3, and its config is `supabase/config.jsonc`. The same settings for the hosted project are in `docs/SUPABASE-SETTINGS.md`.

## Hosted accounts

This overrides any stage prompt that says otherwise. Details: section 9 of `docs/SPEC.md`.

- Rabin does everything in the hosted Supabase and Vercel accounts: projects, settings, environment variables, keys, linking, remote migrations and deploys. Never log in to them, link to them, or run a command against them.
- Never ask for a key or password in the chat. Never read or print a `.env` file. Keep `.env.example` up to date, with names and comments only.
- When something is needed there, stop and give Rabin a numbered checklist, in the form set out in the specification.
- Local Supabase in Docker is also Rabin's to run, unless Claude is asked to.

## Conventions

- Server Components by default. Client Components only where interaction needs them.
- Keep interface, business logic and data access apart.
- Every database change is a new migration file.
- The app must run with plain `next build` and `next start`. Never write files at runtime.
- Large files go straight from the browser to Storage by signed upload link, never through the app server. The one exception is the copy of an exclusive PDF, up to 20 MB, that an investor downloads.
- Black and white design. Never invent figures, client numbers, regulatory status, testimonials, people or achievements. Mark missing copy as a gap and tell Rabin.
- Plain, simple English in the interface and docs.

## Skills

Use the matching skill before starting:

- `database-change`: tables, columns, policies, functions
- `server-action`: server actions and route handlers
- `cms-section`: page section types
- `design-system`: anything visible
- `verify`: before handing work over
- `release`: production release, started only by Rabin

## Working method

- Before significant work: inspect the code, state the approach, the files affected and the security effect, and wait for Rabin's approval.
- Check current official documentation for the installed version. Do not rely on memory for Next.js, Supabase or Tailwind.
- Small steps, one feature branch per stage, meaningful commits. Never push or open a pull request without asking.
- Rabin runs and tests everything: the dev server, builds, typecheck, lint, all tests, local Supabase and screenshots. Do not run these or take screenshots unless asked. This overrides the stage prompts.
- Still write the tests.
- End each stage with the exact commands to run in order, what Rabin should see, and a short list of things to check in the browser. Mark the work "not tested yet" until Rabin reports the results.
- Rabin pastes only the failing part. Fix the cause, then name the single command to run again.
- Never say something works unless Rabin reported it or you were asked to run it and did.
- Save tokens: read only the files needed, do not reprint whole files, keep summaries short.
- Never weaken or skip a test to make it pass.
- Never run a remote database command. Never run a destructive local one without explicit approval.
- The laptop has 7 GB of memory, often with under 2 GB free. Run one heavy thing at a time: not a build, the end-to-end tests and the development server together. Start local Supabase only with the services above and run Playwright with one worker. Give Rabin commands in an order that respects this, and stop anything you were asked to start.
