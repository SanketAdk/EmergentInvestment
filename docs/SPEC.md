# Emergent Investment: specification

This is the source of truth for what we build and why. Work from this file. If a request conflicts with it, say so and ask before going on. If a decision changes, change it here in the same piece of work.

This file is public, like the rest of the repository. Do not add client numbers, names, credentials or anything private.

## 1. What we are building

Emergent Investment is a small, early-stage investment research company in Kathmandu, Nepal. The site publishes research to the public, and exclusive research to its investors.

It is a research library, not a financial platform. It has no payments, trading, portfolios, market data or calculations. The company does not give buy or sell recommendations.

Engineering is right-sized: one Next.js app and one Supabase project. No microservices, no queue, no extra paid services.

One thing is never simplified: access control. Exclusive research must not reach anyone it was not opened to.

## 2. Stack

- Next.js App Router, React, TypeScript in strict mode, Tailwind CSS, Zod, Vitest, Playwright.
- Node 26 and npm, not pnpm. Node is pinned with `"engines": { "node": "26.x" }` and an `.nvmrc`, so the laptop, GitHub Actions and Vercel match.
- Supabase for PostgreSQL, Auth and Storage.
- Our own CMS inside the app. No Sanity, no Payload, no other CMS.
- Tiptap for rich text, open source packages only.
- React Hook Form only for the section editor.
- shadcn/ui only for admin forms and tables.
- Lucide for icons.
- `three` only for the moving scene of the home page.
- ESLint 9, although it no longer gets updates. Three plugins inside `eslint-config-next` (react, import and jsx-a11y) do not declare support for ESLint 10. Move to 10 when they do.
- Any other dependency needs Rabin's approval first.

## 3. Four areas

| Area | For | Address | What it holds |
|---|---|---|---|
| Public site | everyone | `/` | home with the contact section, `/insights` with public articles, `/documents` with public PDFs, disclaimer, privacy, any page the owner adds |
| Investor portal | investors | `/login`, then `/portal` | one dated list of what they may read, reading page, account page |
| Site management | staff | `/admin` | pages and layout, public research, media, menus and settings. For managers also staff accounts and the dashboard |
| Investor management | staff | `/investors` | investor accounts and passwords, exclusive articles and documents, who can read what |

- The public menu always ends with a link to `/login`. The owner can change its label, "Investor Login", but cannot remove it.
- `/investors` belongs to the staff. Investors never use it.
- Nothing public links to `/admin` or `/investors`.
- One staff account opens both `/admin` and `/investors`. Signed out, each shows the staff login.
- The screens for managers answer "not found" to everybody else, signed out or not.
- An investor's details are refused at the staff login, and those of staff at `/login`. Both show the same "incorrect details" message a stranger sees.

## 4. Accounts

Roles
| Role | How many | What they may do |
|---|---|---|
| Superadmin | 1 | everything the owner may, and look after the owner: add, edit, disable, reset, delete, hand over the role |
| Owner | 1 | the daily work, employees, and the dashboard |
| Employee | up to 3 | the daily work: pages, research, media, messages, settings and investors |
| Investor | any number | read what was opened to them |

- "Staff" means the first three. "Managers" means the superadmin and the owner. Where this document says "the owner" for the daily work, it means any member of staff.
- A disabled account keeps its place. Deleting it frees the place, and its research and records stay.
- Nobody can change their own role, their own rank or a higher one.
- Handing over the role of owner is one step that swaps the owner and an employee, by the superadmin only. The old owner gets a username if they had none, and both are logged out.

Creating accounts
- There is no public sign-up anywhere.
- The superadmin is created from the terminal. Managers create employees at `/admin/staff`, with a username and, if wanted, an email.
- Staff create investors with a name and an email, a mobile number, or both.
- The app generates a temporary password and shows it once to the person who asked for it. It is never stored readable, logged or emailed.
- Staff can edit an investor's details, and disable, re-enable or delete the account.

Investor sign-in
- One field takes an email or a mobile number, plus the password.
- An `@` means email. Anything else is normalised to E.164, with +977 as the default country code.

Staff sign-in
- Username or email, password and an authenticator app code.
- Everyone can register a second authenticator as a backup. If all are lost, see section 11.

Passwords
- The first sign-in, and the first after a reset, leads only to a change-password screen.
- Investors have no self-service reset. The login page says "Forgotten your password? Contact us" with the company's phone and email. Staff press "Issue new password" at `/investors`, and a manager does the same for an employee at `/admin/staff`. Staff with a confirmed email and an authenticator can also get a code by email at `/admin/forgotten` (section 11).
- Every password is typed in `src/components/password-field.tsx`. It is hidden at first, an eye button shows and hides it, and sending the form or leaving the page hides it again.
- Any signed-in user can change their own password, after their current password is checked. This includes staff replacing a temporary password at first sign-in, before the authenticator step. If they already have an authenticator registered, its code must be passed first.

## 5. Publishing

- One `publications` table holds articles and documents.
- Visibility is `public`, `investors` (all investors) or `selected` (named investors). The database default is `selected`, so a forgotten choice never leaks.
- Items made in `/admin` are public: that area sets `public` explicitly and does not rely on the default. Items made in `/investors` are exclusive.
- Both areas use the same editor. Moving an item between public and exclusive needs a confirmation. Section 11 has the steps for its images.
- Articles are written in the editor, or imported from Markdown or HTML. Imported HTML is sanitised.
- Documents are PDF only.
- An article may have an optional Nepali version, written or checked by a person. There is no automatic translation.

## 6. CMS

What the owner can change without a developer
- Pages: create, rename, hide, delete, search title and description.
- Layout: add, remove, hide and reorder sections, and choose a ready-made arrangement for each: image left or right, number of columns, light or dark, width.
- Every heading, paragraph, image, button label and link; menu, footer and social links; logo, address, map, phone and email; portal welcome text.
- Drafts, preview of the real page, publish, and version history with restore.

Eight section types
1. Hero
2. Text
3. Text with image
4. List of principles
5. Featured research
6. Featured documents
7. Call to action
8. Contact, with a link to a map, social links and a message form (section 11)

What stays with the developer
- Fonts, spacing, new section types, login and permission rules.
- There is no free-form drag-anywhere builder, and no custom code or embeds.

## 7. Design

- Black and white only, high contrast, in the spirit of CRED: large confident type and a lot of empty space. No heavy animation, gradients or illustration, with one exception: the moving scene of the home page, in section 11.
- Research lists follow Oaktree's memo page: bold title, date written in full, one-paragraph summary, and a PDF link where there is one. Group by year.
- Public and client-only content split the way Marcellus does it: public research open to all, exclusive material behind the login in the header.
- As plain and short as Berkshire Hathaway's site.
- The logo is a black cut-gem mark with a heavy sans-serif wordmark on white. The source is `logo.png`.
- Accessible: WCAG 2.2 AA, full keyboard use, visible focus, respects reduced motion.
- Never invent performance figures, client numbers, regulatory status, testimonials, team members or achievements. If copy is missing, leave a clearly marked gap and tell Rabin.

## 8. Company details for the footer

- Emergent Investment, Dillibazar Height, Kathmandu
- Email: investmentemergent@gmail.com
- Phone: +977 9840329488
- Facebook: https://www.facebook.com/profile.php?id=61597985291026
- LinkedIn: https://www.linkedin.com/company/emergent-investment/
- Instagram: link still to come
- A migration puts these in the settings. After that the owner changes them at `/admin/settings`

## 9. Hosting

Vercel, free Hobby plan
- One deploying account, no paid add-ons, no Vercel storage products.
- The app must still run with plain `next build` and `next start`, so a later move is not a rewrite.
- There is no lasting local disk. Never write files at runtime.

Domain
- The production address is `emergentinvestment.com`, already bought. `www.emergentinvestment.com` redirects to it.

Supabase, free plan
- The hosted project will be a new one, in Mumbai (`ap-south-1`).
- 500 MB of database, 1 GB of files, 5 GB of egress a month, 50 MB per upload.
- It has no backups, and it pauses a project after about a week with too little activity. Stage 9 deals with both.

Uploads
- Large files never pass through the app server. The browser uploads them straight to Supabase Storage with a short-lived signed upload link, which the server issues after checking the caller is the owner. The one exception is the locked copy of an exclusive PDF, up to 20 MB, that an investor downloads (section 11).

Cache Components

Next.js's Cache Components stay off (`cacheComponents: false`), although new projects turn them on. Private pages must be rendered fresh on every request, so an investor who has been removed loses access on the next click. Cache Components mix cached and fresh parts in one page and keep recently visited pages alive in the browser, which makes that harder to be sure of. The Next.js documentation says a later major version will remove the option, so check this section before any major upgrade.

Who works in the hosted accounts

This overrides any stage prompt that says otherwise.
- Rabin does everything in the hosted Supabase and Vercel accounts: projects, settings, environment variables, keys, linking, remote migrations and deploys. Claude never logs in to them, links to them, or runs a command against them.
- Claude never asks for a key or password in the chat, and never reads or prints a `.env` file. `.env.example` is kept up to date with names and comments only.
- When something is needed there, Claude stops and gives a numbered checklist that says:
  - where to click, or which command to run;
  - the exact variable name;
  - where its value comes from;
  - whether it is secret;
  - which Vercel environments need it;
  - how to confirm it worked without showing the value.
- Local Supabase in Docker is also Rabin's to run, unless Claude is asked to.

Who runs and tests the work

This overrides the stage prompts.
- Rabin runs and tests everything: the development server, builds, typecheck, lint, all tests, local Supabase and screenshots. Claude does not, unless asked.
- Claude writes the tests, and never weakens or skips one.
- `npm run check` runs typecheck, lint, unit tests and the build in order, and stops at the first failure.
- Each stage ends with the exact commands to run in order, what Rabin should see, and a short list of things to check in the browser. The work is marked "not tested yet" until Rabin reports the results.
- Rabin pastes only the failing part. Claude fixes the cause and names the single command to run again.

## 10. Security rules

1. **The database decides.** Row Level Security is on for every table, with no access unless a policy grants it. The server checks as well. Hiding a button is never protection.
2. **Roles live in `profiles`**, never in user metadata, which users can edit.
3. **The browser never talks to Supabase Auth or the database directly.** Both Supabase keys are server-only: there is no `NEXT_PUBLIC_` key. Session cookies are httpOnly, secure and sameSite lax. The only browser-to-Supabase traffic is signed file links, signed uploads by staff (section 9), and images in the public image bucket (section 11). The Content Security Policy allows only that Supabase address, for images everywhere and for uploads in `/admin` and `/investors`.
4. **The secret key is used in one server-only module**, and only after the caller is confirmed as staff, or as a manager for staff accounts. It makes logins and sets passwords, which only Supabase Auth keeps. It cannot write to `profiles`: accounts change only through database functions that run as the signed-in person and compare both roles. The exceptions are:
   - the login lookup and login throttling, and noting each login for the dashboard;
   - checking a password and refreshing a session, because Supabase accepts the visitor's address only with this key (section 11). Both answer with an ordinary user session, still under Row Level Security;
   - making one marked copy of an exclusive PDF. The database first allows it as the investor and writes the record. Then this key may fetch that one file and its encrypted password, once and within a minute (section 11);
   - any signed-in user changing their own password, to clear `must_change_password` and end their other sessions. It acts on the caller's own account only, taken from the session and never from input, after the current password is checked. If the caller is staff and already has an authenticator registered, the code must be passed first;
   - giving staff who have forgotten their password a code by email, and setting the new one after Supabase Auth has accepted that code. Nobody is signed in then, so the database decides who may have a code, where it goes and how often (section 11). Also noting that the password and the code of a member of staff were checked just now, before an email changes;
   - two command-line scripts, not reachable from the web: one creates the superadmin, the other resets a lost password or authenticator of the superadmin or the owner (section 11).
5. **Every server action and route handler** checks the caller itself, validates input with Zod and returns only what the screen needs.
6. **Private pages are never cached.** Public pages are cached and refreshed on publish, except public research, which is made on every visit (section 11).
7. **Private files.** PDFs, public ones included, and images used in research or in drafts live in private buckets. They open only through `/files/[id]`, which looks the item up as the current user, then redirects to a signed link valid for 60 seconds. If the lookup finds nothing, answer 404. The link is also signed as the current user, not with the secret key, so the bucket needs its own read policies that match the rules for the item. Investors cannot open the original of an exclusive PDF at all, only a copy made for them (section 11).
8. **Neither a PDF viewer nor a locked, marked copy is copy protection.** Never claim it is.
9. **The GitHub repository is public.** Never commit secrets, `.env` files, the Word document, `.private/`, real investor names or contacts, exclusive research, or database dumps. Test data is obviously fake.

## 11. Settled decisions for later stages

**Owner and portal screens (stage 5)**
- They use a compact type scale: page titles about a third of the size of the public hero, and tighter spacing. The giant type is for the public site only.
- The owner menu shows clearly which area is open, and "Site" becomes "Website".
- The development server runs on port 3100. The browser tests keep port 3000.

**Pages, drafts and saved versions (stage 5)**
- A draft lives only in `revisions`, never beside live content. The live row changes only through `publish_page`.
- Each editor remembers the version it opened. The database refuses a save or publish if a newer version exists, and the owner chooses which to keep. Nothing is lost, because every save stays in history.
- The latest 30 versions of each item are kept, and every published one.
- The home page is made by a migration, because the seed is only for fake local data. It cannot be deleted, hidden, unpublished or moved: the database enforces it.
- Changing the address of a page takes effect at once, with no redirect from the old one. For a live page the owner is warned first.
- Public pages are made on their first visit and then stored, so a build needs no database. `SUPABASE_URL` must be set when building.
- If the database cannot be read, the page answers 500 with "temporarily unavailable". That is never stored, and never turned into "not found".
- A damaged or unknown section is left out of the public page and logged by page and place only, never its content. The editor tells the owner about it.
- The page screens send every change to one owner-only request handler, `/admin/pages/request`, and not to server actions. A server action would redirect an owner whose session has ended, and what they typed would be lost. The handler checks that the request comes from this site, checks the owner, validates, and never redirects.
- If the owner's session ends while editing, a refused save keeps everything on the screen and says how to log in again in another tab.
- Next.js refreshes a public page after the answer has been sent, and does not report a failure. So after each change the owner's browser opens the public address and compares its publish time. If the site does not show the change, the owner is told that it is saved but may not show yet, with a "Refresh the site" button. The button is also always at the end of the list of pages.
- A draft may be unfinished. Publishing asks for everything that visitors will see. Hidden sections are not asked for.
- A damaged section must be removed before the page can be saved again. The old version stays in history.
- Preview saves the draft first, then shows it in a frame at phone and desktop width. Only that one address may be framed, and only by our own site.
- Restoring an old version makes it the newest draft. Nothing is removed from history, and visitors see nothing until it is published. Damaged sections are left out, and the owner is told.
- No screen uses the words slug, revision, JSON or bucket.

**The public menu (stage 5)**
- Every page but the home page has a tick box "Show in the menu", ticked for new pages. It works at once and is not part of the draft. A ticked page has its link while visitors can see the page.
- The order, the web links and the label of the login are in the `menu` row of `site_settings`, which visitors may read. For a page that row holds only the id. The title, address, tick and label are in `pages`, so the rules of the database hide them for a draft or a hidden page.
- So nothing has to be copied when a page is hidden, moved, renamed or deleted: its link follows. A page without a place yet goes last, before the login.
- `/admin/menu` saves the whole menu through `save_menu`, or nothing. It refuses if the menu was saved elsewhere since.
- A web link is an https address, a mailto: link, or an address on this site that starts with one `/`. Everything else is refused, on the screen and on the server, and so are `/admin` and `/investors`. The address of one of the owner's pages is refused too, because that link would not follow the page. Built-in addresses are allowed, so the menu can link to `/insights` and `/documents` without a change to its code.
- The menu is stored with each public page, so a change to it refreshes all of them. The owner's browser then checks the home page for the new menu.
- If the menu cannot be read, a public page answers 500 as above and is not stored. `/login` still opens, with the login link only. "Page not found" in the private areas is made at build time, so it has the login link only.
- "Contact" points to "Get in touch" on the home page. A migration of stage 7 points it to the contact section, `/#contact`. There is no separate contact page.

**Images on public pages (stage 5)**
- The browser may load them directly from a separate public Supabase bucket. This is a deliberate exception to rule 3, only for images that are already public.
- This is for the pages of the site only. PDFs, all images in research, and images in drafts stay private.
- Draft images are private, so publishing a page copies its images to the public bucket.
- The Content Security Policy allows only that Supabase address for images.
- The owner's browser draws each image again, at most 2000 pixels on its longer side, before sending it. This also removes hidden details such as the place where a photo was taken.
- It goes to the private bucket by a signed link for one new file. The server then reads the file itself, and removes it if it is not a real JPEG, PNG or WebP. Only after that can a page use it.
- Publishing makes the public copies before the page changes. If a copy fails, the live page stays as it was. Images in a hidden section stay private.
- After publishing, hiding, unpublishing or deleting a page, a public copy is removed when no live page shows it. Every live page is checked. This is finished before the owner gets an answer. If a copy could not be removed, the owner is told that an image is still public, with a "Try again" button. A copy that someone already downloaded, or that a browser still keeps (up to an hour), cannot be recalled.
- When an image is added, private uploads older than 7 days that no saved version uses are removed, and also files whose upload was not finished within a day.

**The menu at launch (stages 6 and 7)**
- About, Insights, Documents, Contact Us, Investor Login, in this order. The logo leads home. About opens `/#about`, the first text on the home page, and Contact Us opens `/#contact`, also from other pages. Investor Login stands slightly apart. See "The landing page" below.
- Home is a link to `/`. The home page keeps no tick box, because the database refuses one. The owner can add the link at `/admin/menu` as a web link with the address `/`.
- Contact scrolls to the contact section on the home page.

**Public research (stage 6)**
- `/insights` lists the public articles and `/documents` lists the public PDFs. They replace the single `/research` list that was planned before.
- Only the owner uploads: public items at `/admin/research`, exclusive items at `/investors`. Each list shows only its own kind, and the server refuses the other kind there too.
- An exclusive item never appears in either list, not even its title. It appears only in the portal, to those it was opened to.

**Public research pages (stage 6)**
- `/documents`, `/insights` and the pages under them are made on every visit and never stored. If Next.js cannot make a stored page again, it goes on serving the old one, so the title of an item that is now exclusive could stay public. This also makes a future date exact.
- The date is a calendar day. The item and its files are hidden until that day begins in Kathmandu.

**Files of research (stage 6)**
- Every image of an item opens through `/files/[id]`, for public items too, so nothing public is left behind when an item is moved or taken off the site.
- Files follow their item. The policies on `storage.objects` and `media` ask whether the reader can read an item whose live version uses the file, so the rules are written once, on `publications`.
- `publications.file_path` and `image_ids` hold the files of the live version. Only publishing sets them, so a file that is only in a draft never opens for a reader.
- `/files/[id of the item]` gives the live PDF, and stays the same when the PDF is replaced. `/files/[id of the upload]` is for the owner only.
- A PDF is always sent as a download, never shown in the browser tab. Supabase checks a signed link on every request. A browser that shows a PDF asks for more pieces of it later, and those fail once the link is older than 60 seconds. A download is one request, checked only at its start, so a large file on a slow phone arrives complete. If the connection breaks, the reader presses the link on our page again.
- Supabase can give a file a readable name only when it is a download. The name comes from the title of the item.
- PDFs have a private bucket of their own, `private-pdfs`, for PDF files of up to 50 MB, and 20 MB for exclusive research. A row in `pdf_files` means that the server checked the size and the first bytes, `%PDF-`. It reads only the start of the file.
- PDFs of older versions stay, so that they can be restored. Deleting an item deletes its PDFs. An upload that no saved version uses goes after 7 days, and an unfinished one after a day.
- From 800 MB of files the owner gets a warning.
- An upload with no progress for a minute counts as interrupted. The form and the chosen file stay, and "Try again" does not send a file again that had already arrived.

**Personal, locked copies of exclusive PDFs (stage 8g)**
- For exclusive PDFs only, also those of exclusive articles. Public PDFs do not change, and staff download the original, which is recorded.
- An investor opens the same address as before, `/files/[id]`, and gets a copy made for them: a line below every page and a pale slanted text over it, with their name, the date and a copy number. It is locked with AES-256. Everything happens in the memory of the server, so there is nothing to delete later. How the mark looks is set in `src/lib/pdf-copies/look.ts`.
- The order: the database checks the investor, applies the limits and writes the record. Only then is the file fetched, marked, locked and checked, the end is noted, and the copy is sent. If any step fails there is no file, and the page of the item says why. The original is never the answer.
- Limits for each investor: one copy at a time, 10 in an hour, 30 in a day. Each running server makes one copy at a time, and three others wait for up to 20 seconds. Then "try again in a minute".
- An exclusive PDF may have 20 MB, and making a copy may take 10 seconds. A trial copy at the upload finds locked, damaged and slow files. A PDF that came from the public side is tried when it is published. Signed PDFs are accepted with a warning, because the mark breaks the signature in the copies.
- Printing and screen readers are allowed. Copying text and changing the file are not, but a PDF program may ignore that.
- One password for each item, the same for all its readers, made by the server with the first upload: four groups of four, and the dashes are part of it. Replacing the PDF keeps it. An exclusive item with a PDF cannot be published without one, and making the item public deletes it.
- The database keeps the password encrypted with AES-256-GCM, tied to its item. The key, `PDF_PASSWORD_KEY`, is only on our server. If the key is lost, every exclusive PDF needs a new password.
- All active staff may show, copy and change a password. The database asks for a code from the authenticator app of the last 10 minutes and records each time, without the password. It is hidden again after 30 seconds.
- The time of the last code is `updated_at` of the `totp` entry in `auth.mfa_amr_claims`. Refreshing a session does not change it. This is a table of Supabase Auth: `tests/access/pdf-copies.test.ts` notices if an update changes it.
- Each copy is recorded: number, investor, item, time, and whether it was sent. Staff look a number up at `/investors/copies`. The records stay 24 months, also after the account or the item is deleted. One function holds that time, `private.pdf_copies_kept_for()`. **Open: the owner has not agreed to the 24 months yet.**
- It cannot prevent: sharing the file together with its password, screenshots, and removing the lock or the mark with other software. The shared password does not say who passed it on. "Sent" does not mean read. It discourages, and helps to find out where a copy came from.
- Packages: `@cantoo/pdf-lib` and `harfbuzzjs`, for Nepali letters. The font is Noto Sans Devanagari, with its licence beside it. Approved on 2 January 2027.

**Publishing research (stage 6)**
- An item changes only through the functions of the database, also for the owner: `create_publication`, `save_publication_draft`, `publish_publication`, `unpublish_publication` and `set_publication_address`. The owner's direct insert and update were taken away.
- `marked` may be added to read Markdown. Approved on 29 December 2026.

**Articles (stage 6)**
- An article has a text, an optional text in Nepali and an optional PDF version. The PDF follows the article: whoever can read the article can download it, and nobody else.
- The text is checked by `src/lib/rich-text/schema.ts` when it is saved and again when it is shown.
- A Markdown or HTML file is read in the owner's browser. Nothing in it is run or loaded, and the server checks the result like any other text. Images in a file are always left out. So are scripts, embedded parts and links that are not full addresses. The owner is told what was left out.
- A main heading at the very top of the file is left out, because the page shows the title of the item.
- `/insights/[address]` and `/documents/[address]` use one reading page. Wide screens: category, date, "Download PDF", the full list and the memos by year on the left, the text in the middle, the share icons on the right. Phones: one column.
- Sharing is by plain links to LinkedIn, Facebook, X and email, and a button that copies the address. No script or image comes from those sites. Only public items have them, and the portal never does. They always use the address on `emergentinvestment.com`.

**Exclusive research (stage 6)**
- It is edited at `/investors/research`, with the same screens as `/admin/research`. `src/lib/research/area.ts` holds what differs. Each area finds only its own items, also for a request sent by hand.
- A new item is `selected` with nobody chosen, so nobody can read it until the owner says who.
- Who can read an item is not part of the draft. It is saved by itself and works at once, through `set_publication_readers`.
- That function compares what the owner saw with what is stored, and refuses if they differ. So an old tab cannot give access back to someone who was removed.
- When an item is opened to all investors, the names chosen before are removed. They do not come back when it is limited again.
- The list shows how many investors can read each item. An item that is published with nobody chosen says so.

**The portal (stage 6)**
- `/portal` lists everything the investor may read, public items too, newest first. Each one says "Public" or "For investors only". The database makes the list: the code has no filter of its own for readers.
- Search looks for every typed word in the title, summary, category and tags, in English and Nepali. It only narrows that list, and the categories offered are only those in it.
- `/portal/research/[address]` is the reading page, without share icons. An item that is not theirs gives the same "not found" as an address that never existed, and so do its files.
- Links to research in the portal load the page in full. Someone who has just logged in still has the security policy of `/login`, which blocks images.

**Design notes for stage 6**

Reuse as it is:
- `RichTextField` in `src/components/pages/rich-text-field.tsx` for the body of an article, with `src/lib/rich-text/schema.ts` as the check on the server, and `RichText` in `src/components/rich-text.tsx` to show it. The schema is what keeps text safe, not the editor.
- `uploadImage()`, `ImageUpload` and `ImageField` in `src/components/pages/`, with `/admin/images/request` and `src/lib/images/`.
- `refuseUnlessStaff()` in `src/lib/auth/staff-request.ts`: one request handler that never redirects, as in `/admin/pages/request`. Also `LoggedOut`, `SiteCheck` and `useAskBeforeLeaving()`.
- `refresh()` and `refreshAll()` in `src/lib/pages/refresh.ts`, and `visitorClient()` for all public reading.
- `ResearchList` for both public lists and for the portal, which already shows it empty.

Follow the pattern, but do not reuse the code:
- `PageEditor`, `toPage()` and `src/lib/pages/run-command.ts` are made for pages with sections. An article is one text with a title, summary, category, tags and date. Write a smaller editor.
- `save_page_draft`, `publish_page` and `unpublish_page` handle pages only. `revisions.publication_id` is ready, and publications need functions of their own with the same rules: a check of the version that was opened, 30 versions kept, and drafts only in `revisions`.
- For an article, get the images with `imagesIn()` from the rich text schema, and their addresses with `privateImages()`.
- `PreviewFrame` can show any address, but the security policy lets only `/admin/pages/[id]/frame` be framed. Extend `src/lib/security-headers.ts` by one exact address. `VersionList` sends page commands.

Must change:
- Every page of the portal, and everything about an exclusive item, is rendered on each request and never stored.
- The security policy allows uploads and private images in `/admin` and `/investors`, and private images in `/portal`.

**Contact section (stage 7)**
- On the home page: address, phone, email, map, social links and a message form. There is no separate contact page.
- The form has name, email, subject, which is a text field, and message.
- The message is saved first. Then the owner gets an email through Resend. If the email fails, the message stays saved.
- Only the owner reads messages, at `/admin/messages`, and can delete them. Visitors can never read one, not even their own.
- The email comes from an address on our own domain and goes only to the owner, with `Reply-To` set to the visitor. The visitor gets no automatic copy: otherwise a stranger could use the form to send mail to others.
- Everything typed is treated as plain text, on the screen and in the email.
- The number of messages is limited for each network address. A hidden field catches simple spam programs. A short privacy note stands beside the form.
- The Resend key is server-only. Rabin sets it. Without a key the form still saves messages.

How it is built:
- The browser sends the form to `/contact/request`. The server checks that it comes from this site, its size and each field, and calls `send_message` in the database as a visitor. The secret key is not used.
- `send_message` is the only way to write a message. It holds the limits: 5 in an hour and 20 in a day for one network address, and 200 in a day for everyone, so that nobody can fill the database. The address is kept only as an HMAC, for a day.
- The email is sent after the answer to the visitor, with one `fetch` to Resend. It is sent by `src/lib/email/send.ts`. It needs `RESEND_API_KEY`, `CONTACT_EMAIL_FROM` and `CONTACT_EMAIL_TO`. The log gets a status, never what was written.
- `CONTACT_EMAIL_TO` is never written in this repository, and is not the private address used to sign in, unless Rabin chooses that.
- The map: the address, a button "Show map" and a link "Open in Google Maps". Google's map is loaded only after the button is pressed, in a box that has its size from the start, and a line beside it says that Google can then see the visit. It needs no key. Only public pages have the button: the login, the portal and the staff areas have the link at most.
- The policy of public pages allows one frame, `https://www.google.com/maps/embed`. A link from a private page to a public one is a full page load, because the browser otherwise keeps the policy of the private page.
- Staff choose the place with "Link to the map", which takes addresses of Google Maps only, never HTML. When a new link is saved, the server follows it, at most five steps and eight seconds, and checks each address before asking for it: https, and the exact hosts in `src/lib/settings/map-link.ts`. It keeps the place beside the link as `mapPlace`. Without a link, both search for the address.
- Google describes this frame only for addresses copied from its own "Embed a map" window. If it ever stops, the link still works.
- The place name of the section is always `#contact`, also when the owner makes it again.

**Images of exclusive research (stage 6)**
- An image that any saved version of an exclusive item uses can never become public. Old versions count too.
- The database refuses it (EI420) when a page or a public item is published, when a hidden page is shown, when a setting is saved, when an image is marked public, and when a file is copied to the public bucket. The server checks first, so that the owner reads which item it is.
- The other way round too: an exclusive item is not published while the public site uses one of its images.
- The way out is to add the image again as a new file.

**Moving between public and exclusive (stage 6)**
- It is a step of its own, with a warning and a box to tick, under "Address, move or delete".
- `move_publication` does it all or nothing: off the site or out of the portal, no readers, the other kind, and a draft that the owner publishes again.
- It stops, and says where, if the other side uses an image of any version of the item. To exclusive, it also stops while a public copy of an image is left.
- It adds a new saved version, so a tab from before the move cannot publish.
- The owner is warned that copies already downloaded or kept elsewhere cannot be recalled.

**Sitemap, feed and search data (stage 6)**
- `/sitemap.xml` and `/feed.xml` are read as a visitor and made on every visit, like the lists of research. The feed holds titles, dates and summaries of the newest 50 public items.
- The page of a public item has search data (schema.org) and its address on `emergentinvestment.com`. The portal has neither.
- `/robots.txt` names no private area, because that would tell strangers where to look. Private pages ask not to be listed.

**Nonces in the Content Security Policy (stage 4)**
- `/login`, `/portal`, `/admin`, `/investors` and `/files` get a new nonce on every request from `src/proxy.ts`, and do not allow `'unsafe-inline'` scripts.
- Public pages are built ahead of time and cannot carry a nonce, so they still allow `'unsafe-inline'` scripts. Their policy comes from `next.config.ts`, which leaves the private addresses out: each page has exactly one policy.
- Styles allow `'unsafe-inline'` everywhere, because a nonce would block style attributes.
- A policy belongs to the page that was loaded. Links from the public site to `/login` are therefore plain `<a>` links, which load the page in full.

**Login throttling (stage 4)**
- `account_hash` and `ip_hash` are HMAC-SHA256, in hex, with a server-only secret. Never a plain hash: phone numbers are easy to guess, so a plain hash of one can be reversed.
- That secret is `LOGIN_THROTTLE_SECRET`. Rabin sets its value.
- An attempt is counted against what was typed, before anything is looked up. So an unknown account reaches the limit after as many tries as a real one. Each entrance has its own count.
- Authenticator codes, and the current password when changing it, are counted in the same way.
- Every failed login takes at least about one second, because Supabase answers sooner for an account it does not know.
- The server calls `begin_login_attempt` before checking the password, and `clear_login_attempts` after a successful login. Limits in 15 minutes: 5 per account and address, 20 per account, 50 per address.

**Supabase's own sign-in limit (stage 4)**
- Supabase allows 150 password checks and refreshes in 5 minutes for each address, in bursts of 30. All of ours come from one server, so one stranger could use it up for everyone.
- Those two calls send the visitor's address in `Sb-Forwarded-For`. This needs an `sb_secret_` key and a setting in the hosted project: see `docs/SUPABASE-SETTINGS.md`.
- The address is the last one in `x-forwarded-for`. Vercel overwrites that header, so it cannot be faked there. Any other host needs a proxy in front that does the same.

**What staff sign in with (stages 4, 8b and 9)**
- A username that strangers cannot guess, or a private email address, not the company address shown on the site. Otherwise strangers could keep locking the account by guessing passwords.
- It is never committed, shown on the site or used in an example.

**How investors sign in (stage 4)**
- Supabase phone login needs a paid SMS provider, so it is off. Each investor's Auth user has an internal address, `[id]@logins.emergentinvestment.com`. The real email and phone are kept only in `profiles`.
- The server finds the profile by email or phone, then signs in with the internal address. So nobody can trigger a password email to an investor.
- An account that is unknown, disabled or belongs to the other entrance is refused before its password is tested, so no session is opened. Role and status are checked again after sign-in.
- Staff made since stage 8b have an internal address too. The Auth user of the first owner keeps the real email.

**Sessions and database access (stage 3)**
- An access token outlives its session by up to an hour, so the database checks on every request that the session still exists. It also limits session age: 12 hours for staff, 7 days for investors.
- The secret key can read accounts, but not write them. It cannot read or write `publications` or `publication_access`.
- Changing your own password ends every other session and keeps this one, with its authenticator step. Supabase Auth does this for the session that makes the change, and `signOut({ scope: "others" })` then does it again on purpose. `end_sessions()` ends every session, so it is only for acting on another account, and for the reset script.
- Logging out deletes the session in the database first, then the cookies. If the first step fails, the person is told that they are still logged in.
- `publications.created_by` cannot be read or set through the API. It becomes empty if that account is deleted; the research stays.

**Roles in the database (stage 8b)**
- Every policy and function asks `private.is_staff()` or `private.is_manager()`. Both need an active account, a password of their own, the authenticator code and a session of under 12 hours. `private.is_owner()` is gone.
- `private.may_manage()` says who looks after whom: staff after investors, managers after employees, the superadmin after the owner. An account that the caller may not touch gives the same answer as one that does not exist.
- A trigger with a lock keeps one superadmin, one owner and three employees, also when two are added at the same moment.
- Disabling, resetting or changing a role ends the sessions in the same step.
- Employees read the profiles of investors and their own. Managers read all.

**The record of what staff do (stage 8b)**
- Triggers write it, on every table that staff change, in the same step as the change. A request that goes around our screens is recorded too, and a change that cannot be recorded does not happen. Nobody can add to it, change it or delete from it through the API.
- An entry holds the action, the title of the item or the name of the person, the time, the name and role of who did it, and the kind of device. The names are copies, so they stay after a delete. It never holds a password, a code, the value of a setting, the text of a message or a network address.
- Draft saves are one entry for each person, item and hour, with the first and last time and a count. Everything else has its own entry.
- The server reads the browser, the system, and phone, tablet or computer from what the browser says about itself. It is a hint and no proof.
- Limit: Supabase Auth keeps passwords and authenticators, outside our step. There the entry is written first, and without it nothing happens. If Auth then fails, a second entry says that it did not finish.
- Every exclusive PDF that staff open is recorded, each time, before the link is given out. Images of exclusive research load by themselves in the editor, so they have one entry for each person, item and day.
- Limit: the site records that it gave out a link. It cannot see a copy that is passed on. Files sent to or deleted from Storage directly, around our server, are not recorded, because Supabase owns that table.
- `item_people` holds who made each item and who last published it. It is a table of its own for managers, because visitors may read every column of `pages`. "Not known" stands for what happened before.
- Entries go by themselves after 24 months.

**The dashboard (stage 8b)**
- `/admin/dashboard` has three parts: Traffic, Logins and Activity. The database gives them to managers only. Everybody else gets "not found", and no link.
- A login of staff counts only after the code. An unknown account is stored as that, never with what was typed. In a day at most 100 failed logins of unknown accounts and 50 of each known one are stored, and the rest is only counted.
- Stored pages are sent without running our code. So `CountVisit`, a few lines of our own in the layout of the public site, sends the address of the page to `/count.json` after the page is shown. Nothing else is sent, no cookie is set, and it is never in `/admin`, `/investors`, `/portal`, `/login` or a preview.
- The database counts only addresses that everybody can open at that moment, as one total for each page and day. A visitor is never a row: the network address and the browser become one of 16384 points of the day and of the month, through a keyed hash. How many points are marked gives an estimate. The pattern of a day or month goes when it is over.
- Limits: 300 visits an hour for one address, and 20000 a day for the site. The hash of an address is kept for the hour only.
- Staff, browsers run by a program and robots that say so are not counted. PDF downloads are counted at `/files/[id]`, also of exclusive items, without who it was. Deleting an item deletes its count.
- Our server counts as a visitor, like for the message form. The secret key is not used for that.
- This month is compared with the same days of last month. For that, each day also keeps the estimate of its month so far.
- Logins stay 12 months, visits 13 months besides the current one. `docs/PRIVACY-NOTES.md` says all of this in plain words.

**Lost password or authenticator of staff (stages 4 and 8b)**
- The superadmin resets the owner, and managers reset employees, at `/admin/staff`. For the superadmin, or an owner without one, a command-line script run by Rabin with the secret key does it. Both end all sessions.
- A lost authenticator always means a new temporary password too, shown once and never logged. Without this, the old password alone would be enough to register a new authenticator.
- At the next sign-in they replace the temporary password, then register a new authenticator.
- It must ask for confirmation before touching a remote project.
- A forgotten password alone: see "Forgotten password of staff". A lost authenticator is never reset by email.
- The owner can register a second authenticator as a backup.
- Adding a backup or removing one needs a session that has passed the code. The last one cannot be removed on the site.

**Forgotten password of staff (stage 8h)**
- "Forgotten your password?" on the staff login leads to `/admin/forgotten`. Investors have no such page.
- Supabase Auth makes the code and checks it (its recovery by email code). Our server sends it with Resend, because Supabase knows most staff only by an internal address, and its free plan neither writes to everybody nor lets us change its texts.
- The code goes only to the confirmed email of an active superadmin, owner or employee. What is typed finds the account, and the address is read from there. Nobody else gets an email: investors, unknown, unconfirmed and disabled accounts.
- The answer is the same for everybody, and as fast: the account is looked up after the answer has gone out. Every refusal of a code takes 2 seconds and has one text.
- A code works once, for 10 minutes, for 5 guesses, and only in the browser that asked. A new one ends the one before. An account can ask 3 times in an hour and 10 times in a day. A stranger who knows a username can use these up: then the owner gives a new password.
- It changes only the password. It logs nobody in: every session ends, and the normal login follows with the new password and the authenticator code.
- **An account without an authenticator gets no code.** Its mailbox alone would then be enough to set a password, register an authenticator and open everything. The owner gives such a person a new password at `/admin/staff`, and the superadmin does it for the owner.
- Afterwards the person gets an email, and the activity record says so, without the code.
- An email counts as confirmed when a code sent there came back. Under "Your account" staff confirm or change their own, and managers do it for those below them at `/admin/staff`. Each time it needs the password and a new authenticator code of the person who makes the change. The database accepts it only within a minute of that check, once. Until the new address is confirmed nothing changes. Then the old address is told, and codes that are on their way stop working.
- Name and username change without this, and that form has no email any more. An email cannot be removed, only replaced.
- Logging in with an email that is not confirmed works as before.

**Temporary passwords (stage 4)**
- Four groups of four characters, about 77 bits, in lower case and without characters that look alike.
- Shown only in the answer to the click of the person who asked for it. Never in an address, browser storage, a cookie, a log or the activity log, and gone after a refresh.
- Next.js prints server action arguments in development, so `next.config.ts` turns that off.

**Home page and footer (stage 7)**
- The footer shows the logo, a line that the owner writes, the contact details, the social links, and links to the pages at `/disclaimer` and `/privacy` once they are published.
- On a page with the contact section the footer leaves the contact details out, so that they do not stand twice one below the other.
- The settings are stored with each public page, so a change to them refreshes all of them. The owner's browser then checks the home page, as for the menu.
- The marks of other companies are drawn inside our own page, in one colour. `src/components/brand-icons.tsx` says where each comes from.

**Newest articles and PDFs on a page (stage 7)**
- Section types 5 and 6 show the newest public items, 1 to 10 of them. Nothing is chosen by hand.
- Pages are stored, so a page never holds the title of an item: the browser asks `/latest.json` on every visit, and that is never stored. An item that becomes exclusive is gone from every page at once. Without scripts, the link to the whole list is still there.

**Text that is still missing (stage 7)**
- "Disclaimer" and "Privacy" exist as drafts with a text that begins with `[PLACEHOLDER`. No page with such a text can be published.

**Screens of the owner (stage 7)**
- `/admin/settings` saves one group at a time, and refuses if it was saved elsewhere since.
- `/admin/media` lists every image with the places that use it, in any saved version. Only an image that nothing uses can be deleted. Descriptions are written where an image is used.
- `/admin/messages` shows 50 messages at a time.

### The landing page (stage 8c)

- The layout follows an idea of the owner: a white header with widely spaced words, a dark picture over the full width with light, centred serif text and one button, a slim column of round social icons on the right, then calm sections. No text, picture, colour or font of another site was used.
- Order of the home page: the slides, About, the newest insights, the newest documents, contact. The old statement section is hidden, not deleted, and the old version is in the history of the page.
- Two migrations made this, and they change only what still is exactly as an earlier migration left it. What staff changed is never touched.
- A missing text begins with `PLACEHOLDER:` without a square bracket, so that staff can still publish the page. `npm run launch:check` finds it. A text that begins with `[PLACEHOLDER` cannot be published at all, on a page or in research.

### The moving scene

- The section "Large heading" has a third layout, "Slides over the moving scene, full width": up to three slides, each with a heading, text and button, in English and optionally Nepali. The other two layouts show the first slide.
- All slides share one scene, made with `three`, in black, white and greys: dust, then a star, then a galaxy. `src/components/hero/scene.ts` is the only file that imports `three`.
- The text and a still picture, made from our own scene, are in the page itself. The code of the scene is fetched after the page has loaded, and only on a page with this layout.
- The still picture and working slides are all there is with reduced motion, data saving, no WebGL, a lost graphics context or an error.
- Slides change every 10 seconds, and stop on hover, on focus, after someone uses them, and with the pause button, which stops everything that moves.
- This is the one exception to "little or no motion" and to one typeface. It is only for the public site.

### Memos by year

- `/insights` and `/documents` have a sidebar "Memos": one row for each year in Kathmandu time, newest first and open. An article shows the same with its own year open and itself marked. On a phone it is one closed row, and below the article.
- It is made of `<details>`, so it works by keyboard and without JavaScript. It reads titles, dates and addresses only, as a visitor, on every visit. The portal has none.
- Long lists are read 1000 rows at a time, because the data API never answers with more.

### Two people at the same moment

- Whether an image is on the public or the exclusive side is checked under one lock in the database, so a page and an exclusive item can never both take the same image.
- The form of an account carries the details it was opened with. If somebody else changed them since, nothing is saved and the form says so. An email is also a login, so an old screen must not bring one back.

## 12. Assumptions to confirm

- Nepali versions of articles are optional.
- "Promoters" and "investors" are the same people.
- One owner account covers both owner areas.
- The owner signs in with an authenticator code as well as a password.
- Vercel's Hobby plan, which is for personal or non-commercial use, still fits when the site goes live for the company. Stage 9 checks this before launch.
