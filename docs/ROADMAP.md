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
| 6 | Research and portal | not started | Publishing articles and PDFs, the public lists `/insights` and `/documents`, exclusive access, the investor portal, a Home link in the menu |
| 7 | Public site | not started | Remaining section types, the contact section with its form and `/admin/messages`, settings (footer, social links, company details, logo), media, activity log, finished design |
| 8 | Review | not started | Security and quality review, serious findings fixed |
| 9 | Launch | not started | Production Supabase and Vercel, domain, backups with a proven restore |

Results of stage 5, reported by Rabin on 29 December 2026: 253 unit tests, 121 access tests and 64 browser tests pass, and so does the browser checklist, with the menu on a phone.

The menu at launch: Home, Insights, Documents, Contact, Investor Login. Contact is a section of the home page and not a page of its own.

The menu editor was moved from stage 7 to stage 5. The footer, social links and company details stay in stage 7.

Decisions already settled for stages 4 to 7 are in section 11 of `docs/SPEC.md`. It also has design notes for stage 6: read them before planning that stage.
