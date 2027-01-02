/*
 * What `npm run launch:check` looks for. It gets only what a visitor may read.
 * No imports, so that Node.js can run it without a build.
 */

type Section = { id?: string; type?: string; hidden?: boolean };
export type Seen = {
  pages: { slug: string; title: string; sections: unknown }[];
  /** Public research: its address and everything in it. */
  research: { path: string; [field: string]: unknown }[];
  settings: Record<string, unknown>;
};
export type Finding = { level: "stop" | "look"; text: string };

/** As whole words, and in capitals only: "test" is an ordinary word. */
const leftover = /\b(PLACEHOLDER|SAMPLE|TEST|E2E)\b/;
const legal = ["disclaimer", "privacy"];
const builtIn = new Set(["/insights", "/documents", "/login"]);

/** Every text in a value, however deep, without the hidden sections. */
function texts(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(texts);
  if (typeof value !== "object" || value === null) return [];
  if ((value as Section).hidden === true) return [];
  return Object.values(value).flatMap(texts);
}

function leftovers(where: string, value: unknown): Finding[] {
  const found = texts(value).find((text) => leftover.test(text));
  if (found === undefined) return [];
  return [{ level: "stop", text: `${where} still holds: “${found.slice(0, 80)}”` }];
}

const shown = (sections: unknown) =>
  (Array.isArray(sections) ? (sections as Section[]) : []).filter(({ hidden }) => hidden !== true);

/** The places on a page that a link can go to, as src/sections/display.tsx names them. */
function placesOn(sections: unknown): Set<string> {
  const list = shown(sections);
  const places = new Set(list.map(({ id }) => `heading-${id}`));
  if (list.some(({ type }) => type === "contact")) places.add("contact");
  if (list.some(({ type }) => type === "text" || type === "text-image")) places.add("about");
  return places;
}

function menuProblem(href: string, { pages, research }: Seen): string | null {
  if (!href.startsWith("/")) return null;
  const { pathname, hash } = new URL(href, "https://example.com");
  const path = pathname.length > 1 ? pathname.replace(/\/$/, "") : pathname;
  const page = pages.find(({ slug }) => (slug === "home" ? "/" : `/${slug}`) === path);
  if (!page) {
    const isThere = builtIn.has(path) || research.some((item) => item.path === path);
    return isThere ? null : "goes to a page that visitors cannot open";
  }
  const place = decodeURIComponent(hash.slice(1));
  return place && !placesOn(page.sections).has(place) ? "goes to a part of the page that is not there" : null;
}

type MenuItem = { kind?: string; label?: string; href?: string };

export function checkSite(seen: Seen): Finding[] {
  const { pages, research, settings } = seen;
  const findings: Finding[] = [];
  const stop = (text: string) => findings.push({ level: "stop", text });
  const look = (text: string) => findings.push({ level: "look", text });

  for (const { slug, title, sections } of pages) {
    findings.push(...leftovers(`The page “${title}” (${slug})`, [title, sections]));
    if (shown(sections).length === 0) stop(`The page “${title}” (${slug}) is empty.`);
  }
  for (const item of research) findings.push(...leftovers(`Research at ${item.path}`, item));
  for (const [key, value] of Object.entries(settings)) {
    findings.push(...leftovers(`The setting “${key}”`, value));
  }

  if (!pages.some(({ slug }) => slug === "home")) stop("There is no home page.");
  for (const slug of legal) {
    if (!pages.some((page) => page.slug === slug)) stop(`The page “${slug}” is not published.`);
  }

  const company = (settings.company ?? {}) as Record<string, unknown>;
  for (const field of ["name", "address", "email", "phone"]) {
    if (!company[field]) stop(`Company details: “${field}” is empty.`);
  }
  const social = (settings.social ?? {}) as Record<string, unknown>;
  for (const site of ["facebook", "linkedin", "instagram"]) {
    if (!social[site]) look(`No link to ${site}, so its icon is not shown.`);
  }

  const menu = (settings.menu ?? {}) as { items?: MenuItem[] };
  if (!menu.items || menu.items.length === 0) stop("The menu is empty.");
  for (const { kind, label, href } of menu.items ?? []) {
    if (kind !== "link" || !href) continue;
    const problem = menuProblem(href, seen);
    if (problem) stop(`The menu link “${label}” (${href}) ${problem}.`);
    else if (!href.startsWith("/")) look(`Open the menu link “${label}” yourself: ${href}`);
  }
  if (!research.some(({ path }) => path.startsWith("/insights/"))) look("There is no public article yet.");
  if (!research.some(({ path }) => path.startsWith("/documents/"))) look("There is no public PDF yet.");
  return findings;
}

const needed = ["SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY", "SUPABASE_SECRET_KEY", "LOGIN_THROTTLE_SECRET", "PDF_PASSWORD_KEY"];
const forEmail = ["RESEND_API_KEY", "CONTACT_EMAIL_FROM", "CONTACT_EMAIL_TO"];

/** Names only. A value is never given back. */
const isPdfKey = (value: string) =>
  /^[A-Za-z0-9+/_-]{43}=?$/.test(value) && Buffer.from(value, "base64").length === 32;

export function checkEnvironment(values: Record<string, string | undefined>): Finding[] {
  const isMissing = (name: string) => !values[name]?.trim();
  return [
    ...needed.filter(isMissing).map((name): Finding => ({ level: "stop", text: `${name} is not set.` })),
    ...(values.PDF_PASSWORD_KEY?.trim() && !isPdfKey(values.PDF_PASSWORD_KEY)
      ? [{ level: "stop", text: "PDF_PASSWORD_KEY must be 32 random bytes in base64: openssl rand -base64 32." } as const]
      : []),
    ...forEmail
      .filter(isMissing)
      .map((name): Finding => ({ level: "look", text: `${name} is not set, so no email is sent about a message.` })),
  ];
}
