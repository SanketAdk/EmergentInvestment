---
name: cms-section
description: How to build a page section type for our own CMS, covering its schema, editor form, display, arrangements and content migration. Use when adding a section type, or changing the fields, arrangements or appearance of an existing one.
---

# CMS section type

The eight types are listed in section 6 of `docs/SPEC.md`. A ninth needs Rabin's approval.

## One folder per type

Each type lives in `src/sections/[type]/` and is listed in the registry:

- **Schema**: a Zod schema with a version number. It is the only definition of the content.
- **Editor form**: React Hook Form, with labels in plain English and errors beside the field.
- **Display**: a Server Component where possible. It takes validated content only.
- **Arrangements**: a short fixed list, such as image left or right, columns, light or dark, width. No free positioning, custom code or embeds.

## Rules

- Give every type an empty state: a helpful prompt in the editor, and nothing broken on the public page.
- Unknown or invalid content is skipped on the public page with a server log entry. It never breaks the page.
- Images need alternative text, or are marked decorative.
- Images on published public pages load from the public image bucket. Images in drafts and exclusive items stay in the private bucket.
- Links allow only http, https, mailto and tel.
- Featured research and documents show public items only.
- Never put invented copy in defaults.
- A page has two fixed places for the menu: `#contact` is its first contact section, `#about` its first text.

## Changing a schema

1. Raise the version number.
2. Write a migration function from the old version to the new one.
3. Keep old versions readable. Drafts and history still hold them, and restore must work.

## Tests

- Valid, invalid and empty content.
- Every arrangement, in light and dark.
- Old content migrated to the new version.
- Script and `javascript:` link input is harmless.
