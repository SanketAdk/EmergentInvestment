# Roadmap

One stage at a time, in order. Each stage starts with a plan that Rabin approves, and has its own branch from stage 2 on. Update the status here as part of the stage's work.

Status is one of: not started, in progress, "written, not tested yet", done.

| Stage | Name | Status | Result |
|---|---|---|---|
| 1 | Project memory | done | `CLAUDE.md`, the specification, this roadmap, six skills, project permissions |
| 2 | Skeleton and design system | done | Next.js app, checks and CI, black and white components, plain home page |
| 3 | Database and access rules | done | Tables, Row Level Security, and access tests that prove who can read what |
| 4 | Logins and accounts | done | Investor login, owner login with authenticator, investor account management |
| 5 | CMS core | done | Pages, drafts, preview, publish, history, images, first three section types, the menu editor |
| 6 | Research and portal | all 5 rounds written, automatic tests pass, browser checklists not done yet | Publishing articles and PDFs, the public lists `/insights` and `/documents`, exclusive access, the investor portal, a Home link in the menu |
| 7 | Public site | written, automatic tests pass, browser checklist not done yet | Remaining section types, the contact section with its form and `/admin/messages`, settings (footer, social links, company details, logo), media, activity log, finished design |
| 8 | Review | written, automatic tests pass, not looked at by Rabin yet | Security and quality review, serious findings fixed |
| 8b | Roles, activity record, dashboard | all 3 rounds written, automatic tests pass, browser checklist not done yet | Superadmin, owner, employees and investors; a full record of what staff do; a dashboard for managers |
| 8c | Landing page, memos by year, tests, practice launch | written, automatic tests pass, browser checklist not done yet | New home page with a moving scene, `/insights` and `/documents` by year, `docs/TEST-PLAN.md`, `npm run launch:check` |
| 8d | Hardening: every screen as every role, uploads, two people at once, other browsers | written, automatic tests pass, browser checklist not done yet | `e2e/attack`, a corrected `docs/DEPLOY.md` |
| 8e | Office map in the footer | written, automatic tests pass, browser checklist not done yet | "Show map" on public pages, a checked link in the settings |
| 8f | Show and hide passwords | written, automatic tests pass, browser checklist not done yet | One shared field with an eye button, in every password form |
| 8g | Personal, locked copies of exclusive PDFs | written, automatic tests pass, browser checklist not done yet | Name and number on every page, a password for each PDF, a look-up for staff |
| 8h | Forgotten password of staff | written, automatic tests pass, browser checklist not done yet | A code to the confirmed email, never around the authenticator |
| 9 | Launch | not started. The steps are in `docs/DEPLOY.md` | Production Supabase and Vercel, domain, backups with a proven restore |

Results of stage 5, reported by Rabin on 29 December 2026: 253 unit tests, 121 access tests and 64 browser tests pass, and so does the browser checklist, with the menu on a phone.

The menu at launch: About, Insights, Documents, Contact Us, Investor Login. About and Contact Us are sections of the home page and not pages of their own.

The menu editor was moved from stage 7 to stage 5. The footer, social links and company details stay in stage 7.

Rounds of stage 6. Each one waits for the results of the one before.

1. Public PDFs: the editor at `/admin/research`, uploads, `/documents`, `/files/[id]` for visitors. Written. The unit, access and browser tests pass, but for two browser tests of the upload. Those pass since the fix. The browser checklist is not done yet.
2. Public articles: English and Nepali text, an optional PDF, `/insights`, import from Markdown and HTML, the reading page with links to share it. Written. The automatic tests pass. The browser checklist is not done yet.
3. Exclusive items at `/investors/research`, for all investors or people by name. Written. The automatic tests pass. The browser checklist is not done yet.
4. The portal: list, search, category filter, reading. Written. The automatic tests pass. The browser checklist is not done yet.
5. Images of exclusive research never become public, moving between public and exclusive, sitemap, RSS and search data. Written. The automatic tests pass. The browser checklist is not done yet.

Left out of stage 7, because nothing needs it yet: choosing featured items by hand, a picture for links shared on social sites, and a written guide for the owner.

What stage 8 looked at, and what it changed:

- Access rules: every policy, grant and function was read. No hole was found. A test now also holds the exact list of policies, and that no function can be led to a table of someone else.
- Logs hold codes and names of errors only. Private pages are never stored, and public ones set no cookie.
- Accessibility and phone layout: `e2e/review/every-screen.spec.mts` checks names, headings, contrast, sizes and sideways scrolling of every screen at 320 and 1440 pixels. A new screen belongs in its list. Some small links in the editors were made larger.
- An oversized message is refused before it is read.
- Speed: a public page is about 300 KB with its fonts, and has none of the editor.
- No unused code or package was found, and `npm audit` reports nothing for what runs on the site.

For stage 9: on the hosted site, open a PDF of about 40 MB on a real phone with a slow connection. The local site cannot be opened on a phone.

Decisions already settled for stages 4 to 7 are in section 11 of `docs/SPEC.md`. It also has design notes for stage 6: read them before planning that stage.
