# Roadmap

One stage at a time, in order. Each stage starts with a plan that Rabin approves, and has its own branch from stage 2 on. Update the status here as part of the stage's work.

Status is one of: not started, in progress, "written, not tested yet", done.

| Stage | Name | Status | Result |
|---|---|---|---|
| 1 | Project memory | done | `CLAUDE.md`, the specification, this roadmap, six skills, project permissions |
| 2 | Skeleton and design system | done | Next.js app, checks and CI, black and white components, plain home page |
| 3 | Database and access rules | done | Tables, Row Level Security, and access tests that prove who can read what |
| 4 | Logins and accounts | done | Investor login, owner login with authenticator, investor account management |
| 5 | CMS core | in progress: parts 1 to 6 of 7 done; part 7 and the menu written, not tested yet | Pages, drafts, preview, publish, history, images, first three section types, the menu editor |
| 6 | Research and portal | not started | Publishing articles and PDFs, exclusive access, the investor portal |
| 7 | Public site | not started | Remaining section types, settings (footer, social links, company details, logo), media, activity log, finished design |
| 8 | Review | not started | Security and quality review, serious findings fixed |
| 9 | Launch | not started | Production Supabase and Vercel, domain, backups with a proven restore |

The menu editor was moved from stage 7 to stage 5. The footer, social links and company details stay in stage 7.

Decisions already settled for stages 4 to 7 are in section 11 of `docs/SPEC.md`.
