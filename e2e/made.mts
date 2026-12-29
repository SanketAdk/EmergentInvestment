import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { lit } from "../scripts/local-supabase.mts";

/*
 * A list of what the browser tests made, so that they delete that and nothing
 * else. It is a file, so that the next run also cleans up after one that was
 * stopped. Git ignores it.
 */

const file = "playwright/.cache/e2e-made.json";

type Made = {
  /** Addresses of pages. */
  pages: string[];
  /** Addresses of research. */
  research: string[];
  /** Descriptions of images. */
  images: string[];
  /** Email addresses of people. */
  people: string[];
  /** The menu as it was before the tests changed it. */
  menu?: unknown;
};

const nothing: Made = { pages: [], research: [], images: [], people: [] };

export function made(): Made {
  let text: string;
  try {
    text = readFileSync(file, "utf8");
  } catch {
    return nothing;
  }
  // A list from before there was research has no such entry.
  return { ...nothing, ...(JSON.parse(text) as Partial<Made>) };
}

export function change(values: Partial<Made>): void {
  const after = { ...made(), ...values };
  const { pages, research, images, people } = after;
  if ([pages, research, images, people].every((list) => list.length === 0) && !after.menu) {
    return rmSync(file, { force: true });
  }
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(after));
}

/** Call it before making the thing. Answers the name again. */
export function record(kind: "pages" | "research" | "images" | "people", name: string): string {
  change({ [kind]: [...made()[kind], name] });
  return name;
}

/** For "in (…)". It matches nothing when the list is empty. */
export const sqlList = (names: readonly string[]) => names.map(lit).join(", ") || "null";
