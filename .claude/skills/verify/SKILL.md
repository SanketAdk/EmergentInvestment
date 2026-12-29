---
name: verify
description: How to hand finished work to Rabin for testing, covering the commands to run, browser checks and a scan for private data. Use before saying any work is finished, fixed or ready, and before every commit that ends a task.
---

# Verify

Rabin runs every check. Do not start the development server, build, typecheck, lint, test, start local Supabase or take screenshots unless asked. Still write the tests.

## Hand over

Give Rabin the commands that apply, in this order, with what to expect from each. The laptop has little free memory, so only one heavy thing runs at a time.

1. `npm run check`: typecheck, lint, unit tests and build. It stops at the first failure.
2. `npm run test:access`, if the database, login, files or permissions could be affected. It needs local Supabase: `npm run db:start` first, `npm run db:stop` after.
3. `npm run test:e2e`, if behaviour in the browser changed. It tests the last build and needs local Supabase, and the development server must be stopped.
4. `npm run dev`, with a short list of what to look at, at 375 px and 1440 px, and by keyboard.

If Rabin pastes a failure, fix the cause and name the single command to run again.

## Check for private data

The repository is public. Look at `git status`, `git diff` and `git diff --staged` for:

- keys, passwords, tokens, `.env` files;
- the Word document or anything from `.private/`;
- real investor names, contacts or the number of clients;
- exclusive research, dumps or backups.

If something private was already committed, stop and tell Rabin before doing anything else.

## Report

- Mark the work "not tested yet" until Rabin reports the results. Then record the real result of each check.
- Say what has no test, and why.
- Never weaken, skip or delete a test to get a pass.
- Keep it short. Stop anything you were asked to start.
