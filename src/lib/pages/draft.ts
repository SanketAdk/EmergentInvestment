import { z } from "zod";
import { linkHelp } from "@/lib/links";
import { cannotKeep } from "@/lib/rich-text/schema";
import {
  contentIssues,
  missingIn,
  readSections,
  type ReadSection,
  type Section,
} from "@/sections/registry";

/** Everything about a page that is saved as a draft and later published. */
export type PageDraft = {
  title: string;
  searchTitle: string;
  searchDescription: string;
  sections: Section[];
};

const anyWords = z.string().catch("");
const stored = z.object({
  title: anyWords,
  searchTitle: anyWords,
  searchDescription: anyWords,
  sections: z.unknown(),
});

/** A saved version, new or old, read so that nothing in it can break a screen. */
export function readStored(content: unknown): Omit<PageDraft, "sections"> & {
  sections: ReadSection[];
} {
  const { sections, ...rest } = stored.catch({
    title: "",
    searchTitle: "",
    searchDescription: "",
    sections: [],
  }).parse(content);
  return { ...rest, sections: readSections(sections) };
}

/** Messages by field: "title", "[section id].heading", or "[section id]" for a whole section. */
export type Problems = Record<string, string>;

export const mostSections = 60;
// A little under the limit in the database.
const mostBytes = 450_000;

const tooLong = (most: number) => `This is too long. Use at most ${most} characters.`;
const words = (most: number) => z.string().trim().max(most, tooLong(most));

export const pageTitle = words(120).min(1, "Enter a title.");

const outer = z.object({
  title: pageTitle,
  searchTitle: words(120),
  searchDescription: words(320),
  sections: z.array(z.unknown()),
});


function sectionProblems(raw: unknown, position: number): Problems {
  const id = z.object({ id: z.uuid() }).safeParse(raw);
  const key = id.success ? id.data.id : `section-${position}`;
  const problems: Problems = {};
  for (const issue of contentIssues(raw)) {
    // A field of a later slide has a name of its own, such as "slides-0-heading".
    const inSlide = issue.path[0] === "slides" && issue.path.length === 3;
    const field = `${key}.${inSlide ? issue.path.join("-") : String(issue.path[0])}`;
    if (issue.code === "custom" && issue.message === linkHelp) problems[field] ??= linkHelp;
    else if (issue.code === "too_big" && (inSlide || issue.path.length === 1)) {
      problems[field] ??= tooLong(Number(issue.maximum));
    } else problems[field] ??= cannotKeep;
  }
  if (Object.keys(problems).length === 0) {
    problems[key] = "This section cannot be saved. Remove it and add it again.";
  }
  return problems;
}

/** How a text that Rabin still has to supply begins. It must never go on the site. */
const placeholder = "[PLACEHOLDER";

/**
 * A draft may be unfinished, but may never hold anything unsafe or unknown.
 * `complete` is for publishing: then everything that visitors see must be there.
 */
export function checkDraft(
  raw: unknown,
  { complete }: { complete: boolean },
): { draft: PageDraft } | { problems: Problems } {
  const page = outer.safeParse(raw);
  const problems: Problems = {};
  if (!page.success) {
    for (const issue of page.error.issues) problems[String(issue.path[0])] ??= issue.message;
    return { problems };
  }
  const { sections: rawSections, ...rest } = page.data;
  if (rawSections.length > mostSections) {
    return { problems: { page: `Use at most ${mostSections} sections on a page.` } };
  }

  const sections: Section[] = [];
  readSections(rawSections).forEach((result, index) => {
    if ("problem" in result) {
      Object.assign(problems, sectionProblems(rawSections[index], result.problem.position));
      return;
    }
    const { section } = result;
    if (sections.some(({ id }) => id === section.id)) {
      problems[section.id] = "This section is here twice. Remove one of them.";
    }
    sections.push(section);
    if (complete && !section.hidden) {
      for (const [field, message] of Object.entries(missingIn(section))) {
        problems[`${section.id}.${field}`] = message;
      }
    }
  });
  if (complete && Object.keys(problems).length === 0 && !sections.some(({ hidden }) => !hidden)) {
    problems.page = "Add at least one section that visitors can see.";
  }
  const draft: PageDraft = { ...rest, sections };
  if (complete && JSON.stringify(draft).includes(placeholder)) {
    problems.page =
      "This page still holds a text in square brackets that begins with PLACEHOLDER. Replace it with the real text first.";
  }
  if (new TextEncoder().encode(JSON.stringify(draft)).length > mostBytes) {
    problems.page = "This page is too long to save. Move some of it to another page.";
  }
  return Object.keys(problems).length > 0 ? { problems } : { draft };
}
