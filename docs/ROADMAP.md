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
| 7 | Public site | not started | Remaining section types, the contact section with its form and `/admin/messages`, settings (footer, social links, company details, logo), media, activity log, finished design |
| 8 | Review | not started | Security and quality review, serious findings fixed |
| 9 | Launch | not started | Production Supabase and Vercel, domain, backups with a proven restore |

Results of stage 5, reported by Rabin on 29 December 2026: 253 unit tests, 121 access tests and 64 browser tests pass, and so does the browser checklist, with the menu on a phone.

The menu at launch: Home, Insights, Documents, Contact, Investor Login. Contact is a section of the home page and not a page of its own.

The menu editor was moved from stage 7 to stage 5. The footer, social links and company details stay in stage 7.

Rounds of stage 6. Each one waits for the results of the one before.

1. Public PDFs: the editor at `/admin/research`, uploads, `/documents`, `/files/[id]` for visitors. Written. The unit, access and browser tests pass, but for two browser tests of the upload. Those pass since the fix. The browser checklist is not done yet.
2. Public articles: English and Nepali text, an optional PDF, `/insights`, import from Markdown and HTML, the reading page with links to share it. Written. The automatic tests pass. The browser checklist is not done yet.
3. Exclusive items at `/investors/research`, for all investors or people by name. Written. The automatic tests pass. The browser checklist is not done yet.
4. The portal: list, search, category filter, reading. Written. The automatic tests pass. The browser checklist is not done yet.
5. Images of exclusive research never become public, moving between public and exclusive, sitemap, RSS and search data. Written. The automatic tests pass. The browser checklist is not done yet.

For stage 7, the social links in the footer and the contact section:

- One-colour inline SVG icons, from the official brand resources of each company, with a name for screen readers.
- The owner edits the links. An empty link hides its icon.

For stage 9: on the hosted site, open a PDF of about 40 MB on a real phone with a slow connection. The local site cannot be opened on a phone.

Decisions already settled for stages 4 to 7 are in section 11 of `docs/SPEC.md`. It also has design notes for stage 6: read them before planning that stage.
