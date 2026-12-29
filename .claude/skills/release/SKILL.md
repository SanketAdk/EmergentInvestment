---
name: release
description: Steps for a production release of the site, covering checks, backup, migrations, deploy, smoke test and rollback. Manual only, started by Rabin with /release.
disable-model-invocation: true
---

# Release

Not ready for use. Stage 9 completes the steps marked TODO. Until then, stop and say so.

Rabin runs or approves every command that touches a real account. Never ask for a secret in the chat.

1. **Checks.** Run the `verify` skill on the exact commit to be released. Everything passes and the working tree is clean.
2. **Backup.** Take a fresh backup of the database and files, stored outside this repository. Confirm it is complete. TODO (stage 9): exact commands.
3. **Migrations.** Show a dry run against production, then wait for approval before applying. TODO (stage 9): exact Supabase commands.
4. **Deploy.** Migrations must work with the version already live, since it keeps running until the new one is up. TODO (stage 9): exact Vercel steps.
5. **Smoke test on the live site.**
   - Public pages load.
   - The owner can sign in to both owner areas.
   - A test investor can sign in and read only what was opened to them.
   - A stranger gets 404 for an exclusive item and its file.
   - Remove the test investor afterwards.
6. **Rollback.** If the smoke test fails, return to the previous deployment first and investigate second. Undo a database change with a new migration, not by editing an old one. TODO (stage 9): exact steps.

Finish by reporting what was released, the result of each check, and anything not tested.
