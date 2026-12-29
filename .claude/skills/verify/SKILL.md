---
name: verify
description: The checks to run before claiming that work is complete, covering tests, production build, screens and a scan for private data. Use before saying any work is finished, fixed or working, and before every commit that ends a task.
---

# Verify

Run what applies, one heavy thing at a time. The laptop has little free memory, so stop the development server before a build or end-to-end tests.

1. `npm run typecheck`
2. `npm run lint`
3. `npm run test`
4. `npm run test:access`, if the database, login, files or permissions could be affected. It needs local Supabase.
5. `npm run build`
6. `npm run test:e2e`, with one worker, if behaviour in the browser changed.
7. Look at each changed screen at 375 px and 1440 px, and use it by keyboard.

If a script does not exist yet, say so. Do not count it as passed.

## Check for private data

The repository is public. Look at `git status`, `git diff` and `git diff --staged` for:

- keys, passwords, tokens, `.env` files;
- the Word document or anything from `.private/`;
- real investor names, contacts or the number of clients;
- exclusive research, dumps or backups.

If something private was already committed, stop and tell Rabin before doing anything else.

## Report

- List each check with its real result. Show the output of any failure.
- Say what was not run or not tested, and why.
- Never weaken, skip or delete a test to get a pass.
- Stop everything you started.
