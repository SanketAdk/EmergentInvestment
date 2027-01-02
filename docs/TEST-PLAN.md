# Test plan

Each risk, what covers it, and the last result. Commands are in `CLAUDE.md`. "Automatic" means that a test fails when it breaks. All results are from one laptop with local Supabase, on 2 January 2027, unless it says otherwise.

| Kind | Where | Last result |
|---|---|---|
| Unit | next to the code, `npm run test` | 441 pass |
| Access: who can read and change what, directly in the database | `tests/access`, `npm run test:access` | 289 pass |
| Browser, on the production build, in Chromium | `e2e`, `npm run test:e2e` | 156 pass. The public tests also in Firefox: 27 of 28, and WebKit: 23 of 24. The other two are limits of the tests there: an answer from the cache, and touch events |

## Access

| Risk | Test | Kind |
|---|---|---|
| A role reads or changes a table, function or file that is not theirs | every role and a visitor against every table, grant, policy and function: `matrix`, `refusals`, `roles`, `safety-net` | automatic, passes |
| A screen or a file opens for the wrong person, also by a changed, old or expired link | `attack/every-address`: every address for eight kinds of people, in five forms of request. A new screen fails until it is on the list | automatic, passes |
| A new table or function is added without rules | `safety-net` holds the exact lists | automatic, passes |
| Other people's ids, direct calls to actions and handlers | `accounts/direct-calls`, `accounts/staff`, "neither area changes the items of the other, also by hand" | automatic, passes |
| Disabled account, temporary password, missing authenticator, old session | `sessions`, `accounts/entrances`, `accounts/investors` | automatic, passes |
| Somebody raises their own role | `roles`, `codes` ("user metadata gives no role"), forged tokens | automatic, passes |
| A second superadmin or owner, a fourth employee, two added at once | `roles` | automatic, passes |

## Login

| Risk | Test | Kind |
|---|---|---|
| Guessing passwords, also in parallel or from many addresses | `login-limits` | automatic, passes |
| Guessing codes, an old code, the same code twice | `codes`, `accounts/direct-calls` | automatic, passes |
| Finding out which accounts exist | "an unknown account reaches the limit after as many tries as a real one" | automatic, passes |
| A code for a forgotten password that is guessed, used, replaced, too old, or of somebody else | `accounts/forgotten`, `tests/access/recovery` | automatic, passes |
| Finding out accounts by the forgotten password, by its words or its time | `accounts/forgotten` | automatic, passes |
| A code sent to an old, unconfirmed, typed or investor's address | the same two. Every email goes to a catcher on this computer | automatic, passes. A real email: manual, after launch |
| Staff pages after a new password, without the authenticator | `accounts/forgotten` | automatic, passes |
| An email of staff changed without password, code or the new mailbox | `accounts/forgotten`, `tests/access/recovery` | automatic, passes |
| Faked address headers | unit tests of `visitor-address` | automatic, passes. On Vercel: manual, after launch |
| A redirect to another site | "a changed login, code or logout form leads to no other site" in `accounts/redirects` | automatic, passes |
| A shown password is sent, kept or logged while it is visible, or the field loses text or cursor | `accounts/show-password` | automatic, passes, also in Firefox. In WebKit all but the steps after logging in: it keeps no secure cookies on a plain http address |
| Logout everywhere, handing over the owner role | `sessions`, `accounts/entrances`, `roles` | automatic, passes |

## Leaks

| Risk | Test | Kind |
|---|---|---|
| Exclusive titles, images and files in public HTML, lists, sitemap, feed, search data and share previews, before and after a move | `research/exclusive`, `research/moving`, `tests/access/moving` | automatic, passes |
| Exclusive items and drafts in Memos, their counts or years | `research/memos` | automatic, passes |
| Staff names or ids in public pages | `site/leaks` | automatic, passes |
| Keys in the files for the browser | `site/leaks` | automatic, passes |
| Google learns of a visit before "Show map" is pressed, or a map link leads the server elsewhere | `site/map`, unit tests of `map-link` | automatic, passes |
| Private pages stored by a browser or cache | `accounts/entrances`, `review/every-screen` | automatic, passes |
| Internal words in errors | `site/failure` | automatic, passes |
| Private words in logs | unit tests of `safe-reason` and the contact email | automatic, passes |

## Input

| Risk | Test | Kind |
|---|---|---|
| Scripts in text, links and names; imports | "pasted scripts, links and event attributes are never stored", import test, unit tests of links and rich text | automatic, passes |
| Wrong, disguised, damaged or too large files | `cms/images`, `research/pdfs`, unit tests of images and PDF rules | automatic, passes |
| Empty, huge, repeated posts, and posts from another site | `site/contact`, `accounts/direct-calls` | automatic, passes |
| Exactly 50 MB and one byte more, a used or changed upload address, odd file names | `attack/uploads` | automatic, passes |
| An exclusive PDF without its lock or mark, for anybody but staff | `research/copies`, `attack/every-address`, `tests/access/pdf-copies` | automatic, passes |
| The password of a PDF by hand, by the wrong person, or with an old code | `research/copies`, `tests/access/pdf-copies` | automatic, passes |
| Locked, cut off, signed, turned, cropped, scanned PDFs and Nepali names in a copy | `src/lib/pdf-copies/copy.test.ts`, judged by Poppler, another PDF program. It needs `pdfinfo` | automatic, passes |
| False headers, other methods, addresses in capitals | `attack/every-address` | automatic, passes |
| Extra headers through the contact form | unit tests of the message: line ends are taken out | automatic, passes |
| Nepali text and emoji | `site/contact`, `research/memos`, `review/every-screen` | automatic, passes |

## Two people at once

| Risk | Test | Kind |
|---|---|---|
| Two edit one page, or publish what they have not seen | "a second tab is warned", "of two saves at the same moment, one wins" | automatic, passes |
| Publishing while another moves an item, with a shared image | `tests/access/moving`, "two people at the same moment" | automatic, passes |
| Two edit one investor or member of staff | "details of a person that somebody else changed are not put back by an old screen" | automatic, passes |
| One publishes an article while another makes it exclusive | "never public and exclusive at once" | automatic, passes |
| A double click | `site/contact` for the form. Accounts have unique names, and saves carry a version | automatic, passes |
| Connection lost while saving, or the session ended | "a save after the session has ended keeps the text", "what was typed stays when it fails" | automatic, passes. The short account forms are not kept: accepted |

## Failure

| Risk | Test | Kind |
|---|---|---|
| The database does not answer | `site/failure`: a second copy of the site without a database | automatic, passes |
| A setting is missing or wrong | tried once by hand, with a wrong key: same clear pages | manual, done |
| Email does not answer | unit test: the message is kept, and the log holds no words of it | automatic, passes. A real email: manual, after launch |
| An upload breaks off, a link has expired | `research/pdfs`, `tests/access/research` | automatic, passes |
| Storage is full | only the count of used space is tested. A really full storage was **not tried** | open |

## Dates

| Risk | Test | Kind |
|---|---|---|
| Midnight and New Year in Kathmandu, month totals, the 12 months | unit tests of `research-list`, `research`, `activity`, `count` and `compare`; `tests/access/dashboard` | automatic, passes |

## Screens

| Risk | Test | Kind |
|---|---|---|
| Any screen at 320, 375, 720 (1440 at 200 percent zoom), 768, 1024, 1440 and 1920 pixels: names, headings, contrast, sizes, sideways scrolling, squeezed headings | `review/every-screen`. A new screen belongs in its list | automatic, passes |
| Keyboard only, reduced motion, no JavaScript, no WebGL, a lost graphics context | `site/home`, `research/memos`, `site.spec` | automatic, passes |
| Ugly or cut off, though no rule is broken | `SCREENSHOTS=<folder> npx playwright test e2e/review`, and look | manual, done |
| Firefox | the public pages, contact form and logins were run once: 42 tests | manual, passes |
| Safari | WebKit needs system packages that only an administrator can install | **not tried**: use a real iPhone |
| A locked copy in Adobe Reader, on an iPhone and on an Android phone; a real signed PDF; a copy made on Vercel | | **not tried**: manual, before launch |
| A real screen reader and a real phone | | **not tried**: manual, before launch |

## Speed

Production build, a phone profile with a processor four times slower, 1.6 Mbit/s and 150 ms delay, the middle of three visits. **A laptop is not a real phone**, and this one draws the scene without a graphics card.

| Page | Largest content (goal: under 2.5 s) | Layout shift (goal: under 0.1) | Longest task | Size |
|---|---|---|---|---|
| `/` | 1.48 s | 0.001 | 0.29 s | 508 KB |
| `/insights` | 0.72 s | 0.000 | 0.19 s | 277 KB |
| `/documents` | 0.72 s | 0.000 | 0.22 s | 277 KB |
| `/login` | 0.69 s | 0.000 | 0.13 s | 312 KB |

## Packages, history and launch

| Risk | Check | Kind |
|---|---|---|
| A package with a known hole | `npm audit`: none | manual, done |
| A secret or private data in the repository or its history | search of all commits: none | manual, done |
| The migrations do not work from zero, or the scripts for accounts fail | a throwaway project on this computer | manual, done |
| A backup cannot be restored | the same: rows, rules, functions and files came back the same | manual, done locally. **Not tried** with a hosted project |
| Leftover texts, broken menu links, unpublished legal pages | `npm run launch:check` | manual, before launch |
