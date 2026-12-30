---
name: design-system
description: The black and white visual rules, type, spacing, lists, forms and accessibility checks for Emergent Investment. Use for any visible interface work, including pages, components, forms, error screens and layout or style fixes.
---

# Design system

Large confident type, a lot of empty space, very little else. Section 7 of `docs/SPEC.md` has the references. Reuse an existing component before making one.

## Look

- **Colour**: black, white and the few greys in the Tailwind theme. No accent colour, not even for errors. No gradients, shadows for decoration, or illustration.
- **Type**: one heavy sans-serif family. Use the theme's scale and never one-off sizes. Very large headings, comfortable body text, lines of about 65 characters.
- **Spacing**: use the theme's scale. When unsure, add space and remove elements.
- **Motion**: little or none. Respect reduced motion. The one exception is the scene of the home page, with its serif heading: see "The moving scene" in section 11 of `docs/SPEC.md`.
- **Logo**: gem mark and wordmark, black on white or white on black. Never stretch, tint or decorate it.

## Owner and portal screens

- `/admin`, `/investors` and `/portal` use a compact type scale: page titles about a third of the size of the public hero, and tighter spacing. The giant type is for the public site only.
- The owner menu shows clearly which area is open, by more than weight or shade alone, and with `aria-current` for screen readers. Its items are "Website", "Investors" and "Your account", and for managers also "Staff" and "Dashboard".

## Research list

Grouped by year, newest first. Each item has a bold title, the date written in full, a one-paragraph summary, and a PDF link where there is one. The public site and the portal use the same component.

## Forms

- A visible label on every field. A placeholder is not a label.
- Design every state: default, focus, error, disabled, working, done.
- Errors use words and an icon or border, since there is no colour to rely on. Link them to the field for screen readers.
- Login errors never say which part was wrong.

## Accessibility: WCAG 2.2 AA

- Everything works by keyboard, in a sensible order, with a clearly visible focus.
- Text contrast is at least 4.5:1. Check the greys.
- One `h1` per page, headings in order, real buttons and links.
- Touch targets are at least 24 by 24 px, and larger for main actions.
- Nepali text has `lang="ne"` and a font that supports Devanagari.

## No invented claims

Never make up performance figures, client numbers, regulatory status, testimonials, team members or achievements. No stock photos presented as the team or office. If copy is missing, leave a clearly marked gap and tell Rabin.

## Before finishing

Look at screenshots at 375 px and 1440 px, in light and dark, with very long and very short content.
