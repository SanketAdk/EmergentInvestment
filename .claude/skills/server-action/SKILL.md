---
name: server-action
description: The required order of checks for server code that a browser can call. Use when adding or changing a Next.js server action or route handler, including file links, uploads, login and account actions.
---

# Server action or route handler

Anyone can call these directly with any input. A page or layout check does not protect them.

## Order inside the function

1. **Check the caller** with `requireStaff()`, `requireManager()` or `requireInvestor()`. If it is meant to be public, say so in a comment.
2. **Validate all input** with a Zod schema: arguments, form data, route parameters and search parameters.
3. **Make the change** as the signed-in user, so the database applies its rules too.
4. **The database writes the activity record**, by triggers. Only a change that Supabase Auth keeps, such as a password, must be recorded by the server, before it is made: see `src/lib/activity/own.ts`. Never log passwords, tokens or file links.
5. **Refresh the right pages.** Only the public pages affected. Private pages are never cached.
6. **Return a small typed result**: success, or a safe message. No database errors, no whole rows, no hint that a hidden item exists.

## Screens with long text

The page editor uses a route handler and not a server action, because `requireStaff()` redirects, and a person whose session has ended would lose what they typed. Use `staffGate()` there, answer "signed-out", and check the `Origin` header, which Next.js checks only for server actions. See `src/app/admin/pages/request/route.ts`.

## Secret key

Use it only through its one server-only module, and only after the caller is confirmed as staff, or as a manager for staff accounts. It cannot write to `profiles`: use the functions in `src/lib/accounts/change.ts`. The full list of exceptions:

- login lookup and login throttling;
- checking a password and refreshing a session, through `forwardingFetch` only, so that Supabase sees the visitor's address;
- making one marked copy of an exclusive PDF, in `src/lib/pdf-copies/give.ts`. Only with the id that `start_pdf_copy()` answered to the investor in the same request, never with an id or a path from outside;
- any signed-in user changing their own password. Take the account id from the session, never from input. Check the current password first. If a member of staff already has an authenticator registered, the code must be passed first;
- giving staff who have forgotten their password a code by email, and setting the new one after Supabase Auth has accepted that code, in `src/lib/auth/recovery.ts` only. The address comes from the account, never from the request, and every answer is the same for an account that may not have one;
- two command-line scripts, never reachable from the web: one creates the superadmin, the other resets the superadmin or the owner. Both ask for confirmation before touching a remote project.

A new exception needs Rabin's approval and a change to `docs/SPEC.md`.

## Moving an item between public and exclusive

`move_publication` does it, all or nothing, and stops if the other side uses the same images. The rules are in section 11 of the specification. Images of research open only through `/files/[id]`, so there are no public copies to delete. Warn the owner that copies already downloaded cannot be recalled. Test that the old addresses stop working.

## Tests

Call the action directly and test the refusals as well as the success:

- a visitor, and the wrong role;
- a disabled account, and one still on a temporary password;
- a staff session without the authenticator step;
- an employee, for anything that only managers may do;
- invalid input, and another person's id.
