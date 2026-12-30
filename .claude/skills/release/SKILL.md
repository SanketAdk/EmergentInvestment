---
name: release
description: Steps for a production release of the site, covering checks, backup, migrations, deploy, smoke test and rollback. Manual only, started by Rabin with /release.
disable-model-invocation: true
---

# Release

Not ready for use until the first launch, with the steps in `docs/DEPLOY.md`, is done. Until then, stop and say so.

Rabin does everything in the hosted Supabase and Vercel accounts, including backups, remote migrations and deploys. This overrides any stage prompt that says otherwise.

- Never log in to those accounts, link to them, or run a command against them.
- Never ask for a key or password in the chat, and never read or print a `.env` file.
- For each step there, stop and give Rabin a numbered checklist: where to click or which command to run, the exact variable name, where its value comes from, whether it is secret, which Vercel environments need it, and how to confirm it worked without showing the value. Wait for the result before going on.

1. **Checks.** Run the `verify` skill on the exact commit to be released. Everything passes and the working tree is clean.
2. **Backup.** Rabin takes a fresh backup of the database and files, stored outside this repository. Give the checklist, including how to confirm it is complete. The steps are in `docs/DEPLOY.md`, section 7.
3. **Migrations.** Test the migrations on local Supabase. Rabin then does a dry run against production, checks it, and applies them. The steps are in `docs/DEPLOY.md`, section 2, steps 3 and 4.
4. **Deploy.** Rabin deploys. Migrations must work with the version already live, since it keeps running until the new one is up. The steps are in `docs/DEPLOY.md`, section 3.
5. **Smoke test on the live site.** Rabin signs in and does the checks that need an account.
   - Public pages load.
   - Staff can sign in to both staff areas, and an employee gets "not found" at `/admin/staff`.
   - A test investor can sign in and read only what was opened to them.
   - A stranger gets 404 for an exclusive item and its file.
   - Remove the test investor afterwards.
6. **Rollback.** If the smoke test fails, Rabin returns to the previous deployment first and we investigate second. Undo a database change with a new migration, not by editing an old one. The steps are in `docs/DEPLOY.md`, section 9.

Finish by reporting what was released, the result of each check, and anything not tested.
