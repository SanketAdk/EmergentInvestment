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
  /** Descriptions of images. */
  images: string[];
  /** Email addresses of people. */
  people: string[];
  /** The menu as it was before the tests changed it. */
  menu?: unknown;
};

export function made(): Made {
  let text: string;
  try {
    text = readFileSync(file, "utf8");
  } catch {
    return { pages: [], images: [], people: [] };
  }
  return JSON.parse(text) as Made;
}

export function change(values: Partial<Made>): void {
  const after = { ...made(), ...values };
  if (after.pages.length + after.images.length + after.people.length === 0 && !after.menu) {
    return rmSync(file, { force: true });
  }
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(after));
}

/** Call it before making the thing. Answers the name again. */
export function record(kind: "pages" | "images" | "people", name: string): string {
  change({ [kind]: [...made()[kind], name] });
  return name;
}

/** For "in (…)". It matches nothing when the list is empty. */
export const sqlList = (names: readonly string[]) => names.map(lit).join(", ") || "null";
