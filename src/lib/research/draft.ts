import { z } from "zod";
import { type ImageUse, imageUse } from "@/lib/rich-text/schema";
import { describeImage } from "@/sections/define";

/** Everything about an item that is saved as a draft and later published. */
export type ItemDraft = {
  title: string;
  summary: string;
  /** Calendar date as YYYY-MM-DD, or empty. */
  date: string;
  category: string;
  tags: string[];
  cover: ImageUse | null;
  titleNe: string;
  summaryNe: string;
  /** The PDF, by its id in pdf_files. */
  fileId: string | null;
};

/** Messages by field. "item" is for the whole of it. */
export type Problems = Record<string, string>;

export const mostTags = 12;

const tooLong = (most: number) => `This is too long. Use at most ${most} characters.`;
const words = (most: number) => z.string().trim().max(most, tooLong(most));

export const itemTitle = words(200).min(1, "Enter a title.");

const draft = z.object({
  title: itemTitle,
  summary: words(2000),
  date: z.union([z.literal(""), z.iso.date()], "Enter a full date."),
  category: words(60),
  tags: z
    .array(words(40).min(1))
    .max(mostTags, `Use at most ${mostTags} tags.`)
    .transform((tags) => [...new Set(tags)]),
  cover: imageUse.nullable(),
  titleNe: words(200),
  summaryNe: words(2000),
  fileId: z.uuid().nullable(),
}) satisfies z.ZodType<ItemDraft>;

/** What the owner typed, such as "Energy, Nepal", as separate tags. */
export const splitTags = (typed: string): string[] =>
  typed
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean);

export const newDraft = (title: string, date: string): ItemDraft => ({
  title,
  summary: "",
  date,
  category: "",
  tags: [],
  cover: null,
  titleNe: "",
  summaryNe: "",
  fileId: null,
});

const anyWords = z.string().catch("");
const stored = z.object({
  title: anyWords,
  summary: anyWords,
  date: z.iso.date().catch(""),
  category: anyWords,
  tags: z.array(z.string()).catch([]),
  cover: imageUse.nullable().catch(null),
  titleNe: anyWords,
  summaryNe: anyWords,
  fileId: z.uuid().nullable().catch(null),
});

/** A saved version, new or old, read so that nothing in it can break a screen. */
export const readStored = (content: unknown): ItemDraft =>
  stored.catch(newDraft("", "")).parse(content);

/**
 * A draft may be unfinished, but may never hold anything unsafe or unknown.
 * `complete` is for publishing: then everything that readers see must be there.
 */
export function checkDraft(
  raw: unknown,
  { complete }: { complete: boolean },
): { draft: ItemDraft } | { problems: Problems } {
  const read = draft.safeParse(raw);
  const problems: Problems = {};
  if (!read.success) {
    for (const issue of read.error.issues) {
      const field = String(issue.path[0] ?? "item");
      problems[field] ??= field === "cover" ? "This image cannot be saved. Choose it again." : issue.message;
    }
    return { problems };
  }
  const item = read.data;
  if (complete) {
    if (!item.summary) problems.summary = "Write a summary of one paragraph.";
    if (!item.date) problems.date = "Choose a date.";
    if (!item.fileId) problems.file = "Upload a PDF.";
    if (item.cover && !item.cover.decorative && !item.cover.alt) problems.cover = describeImage;
  }
  return Object.keys(problems).length > 0 ? { problems } : { draft: item };
}
