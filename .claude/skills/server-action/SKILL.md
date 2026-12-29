---
name: server-action
description: The required order of checks for server code that a browser can call. Use when adding or changing a Next.js server action or route handler, including file links, uploads, login and account actions.
---

# Server action or route handler

Anyone can call these directly with any input. A page or layout check does not protect them.

## Order inside the function

1. **Check the caller** with `requireOwner()` or `requireInvestor()`. If it is meant to be public, say so in a comment.
2. **Validate all input** with a Zod schema: arguments, form data, route parameters and search parameters.
3. **Make the change** as the signed-in user, so the database applies its rules too.
4. **Write the activity log** for owner actions. Never log passwords, tokens or file links.
5. **Refresh the right pages.** Only the public pages affected. Private pages are never cached.
6. **Return a small typed result**: success, or a safe message. No database errors, no whole rows, no hint that a hidden item exists.

## Screens with long text

The page editor uses a route handler and not a server action, because `requireOwner()` redirects, and an owner whose session has ended would lose what they typed. Use `ownerGate()` there, answer "signed-out", and check the `Origin` header, which Next.js checks only for server actions. See `src/app/admin/pages/request/route.ts`.

## Secret key

Use it only through its one server-only module, and only after the caller is confirmed as owner. The full list of exceptions:

- login lookup and login throttling;
- checking a password and refreshing a session, through `forwardingFetch` only, so that Supabase sees the visitor's address;
- any signed-in user changing their own password. Take the account id from the session, never from input. Check the current password first. If the owner already has an authenticator registered, the code must be passed first;
- two command-line scripts, never reachable from the web: one creates the first owner, the other resets a lost owner authenticator. Both ask for confirmation before touching a remote project.

A new exception needs Rabin's approval and a change to `docs/SPEC.md`.

## Moving an article from public to exclusive

Stop if another public page or item uses the same images, and tell the owner where. Otherwise unpublish the article, copy its images to the private bucket, switch the references, then delete the public copies. If any step fails, the article stays unpublished. Warn the owner that copies already downloaded or cached cannot be recalled. Test that the old links stop working at the source.

## Tests

Call the action directly and test the refusals as well as the success:

- a visitor, and the wrong role;
- a disabled account, and one still on a temporary password;
- an owner session without the authenticator step;
- invalid input, and another person's id.
