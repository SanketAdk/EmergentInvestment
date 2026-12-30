import { z } from "zod";
import { linkHelp } from "@/lib/links";
import {
  cannotKeep,
  type ImageUse,
  imagesIn,
  imageUse,
  isEmptyRichText,
  type RichTextDoc,
  richText,
} from "@/lib/rich-text/schema";
import { describeImage, missingDescriptions } from "@/sections/define";
import type { ItemKind } from "./kinds";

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
  /** The PDF, by its id in pdf_files. An article may have one too. */
  fileId: string | null;
  /** The text of an article. Always null for a PDF. */
  body: RichTextDoc | null;
  bodyNe: RichTextDoc | null;
};

/** Messages by field. "item" is for the whole of it. */
export type Problems = Record<string, string>;

export const mostTags = 12;
const placeholder = "[PLACEHOLDER";
// A little under the limit in the database.
const mostBytes = 450_000;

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
  body: richText.nullable().default(null),
  bodyNe: richText.nullable().default(null),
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
  body: null,
  bodyNe: null,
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
  body: richText.nullable().catch(null),
  bodyNe: richText.nullable().catch(null),
});

/** A saved version, new or old, read so that nothing in it can break a screen. */
export const readStored = (content: unknown): ItemDraft =>
  stored.catch(newDraft("", "")).parse(content);

const storedText = richText.nullish();

/** Whether a saved text cannot be shown, so that readStored() left it out. */
export function hasDamagedText(content: unknown): boolean {
  const texts = z.object({ body: z.unknown(), bodyNe: z.unknown() }).partial().safeParse(content);
  return (
    texts.success &&
    [texts.data.body, texts.data.bodyNe].some((text) => !storedText.safeParse(text).success)
  );
}

/** Every image of an item, the cover too. */
export const imagesOf = ({ cover, body, bodyNe }: Pick<ItemDraft, "cover" | "body" | "bodyNe">) =>
  [...(cover ? [cover] : []), ...[body, bodyNe].flatMap((text) => (text ? imagesIn(text) : []))];

const isEmpty = (text: RichTextDoc | null) => !text || isEmptyRichText(text);

function message(field: string, issue: { message: string }): string {
  if (field === "cover") return "This image cannot be saved. Choose it again.";
  if (field === "body" || field === "bodyNe") {
    return issue.message === linkHelp ? linkHelp : cannotKeep;
  }
  return issue.message;
}

/**
 * A draft may be unfinished, but may never hold anything unsafe or unknown.
 * `complete` is for publishing: then everything that readers see must be there.
 */
export function checkDraft(
  raw: unknown,
  { kind, complete }: { kind: ItemKind; complete: boolean },
): { draft: ItemDraft } | { problems: Problems } {
  const read = draft.safeParse(raw);
  const problems: Problems = {};
  if (!read.success) {
    for (const issue of read.error.issues) {
      const field = String(issue.path[0] ?? "item");
      problems[field] ??= message(field, issue);
    }
    return { problems };
  }
  const item: ItemDraft =
    kind === "article" ? read.data : { ...read.data, body: null, bodyNe: null };
  if (complete) {
    if (!item.summary) problems.summary = "Write a summary of one paragraph.";
    if (!item.date) problems.date = "Choose a date.";
    if (kind === "document" && !item.fileId) problems.file = "Upload a PDF.";
    if (kind === "article" && isEmpty(item.body)) problems.body = "Write the text of the article.";
    if (!isEmpty(item.bodyNe) && !item.titleNe) {
      problems.titleNe = "The Nepali text needs a title in Nepali.";
    }
    for (const field of ["body", "bodyNe"] as const) {
      const text = item[field];
      if (text && missingDescriptions(imagesIn(text))) {
        problems[field] = "An image has no description. Select it and press “Describe image”.";
      }
    }
    if (item.cover && !item.cover.decorative && !item.cover.alt) problems.cover = describeImage;
    // As for a page: a text that still waits for its real words never goes out.
    if (JSON.stringify(item).includes(placeholder)) {
      problems.item =
        "This item still holds a text in square brackets that begins with PLACEHOLDER. Replace it with the real text first.";
    }
  }
  if (new TextEncoder().encode(JSON.stringify(item)).length > mostBytes) {
    problems.item = "This item is too long to save. Shorten it, or add part of it as a PDF.";
  }
  return Object.keys(problems).length > 0 ? { problems } : { draft: item };
}
