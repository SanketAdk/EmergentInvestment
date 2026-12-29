import { z } from "zod";
import { safeLink } from "@/lib/links";

/*
 * The only text formatting we keep. The editor stores this shape, and both
 * saving and showing check it. An unknown kind of block fails the check. Any
 * extra property, such as an event attribute, is dropped.
 */

/** An image as it is used in one place, with its own description there. */
export const imageUse = z.object({
  mediaId: z.uuid(),
  alt: z.string().trim().max(500),
  decorative: z.boolean(),
});
export type ImageUse = z.infer<typeof imageUse>;

const mark = z.discriminatedUnion("type", [
  z.object({ type: z.literal("bold") }),
  z.object({ type: z.literal("italic") }),
  z.object({ type: z.literal("link"), attrs: z.object({ href: safeLink }) }),
]);
export type Mark = z.infer<typeof mark>;

const inline = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("text"),
    text: z.string().max(50_000),
    marks: z.array(mark).max(3).optional(),
  }),
  z.object({ type: z.literal("hardBreak") }),
]);
export type Inline = z.infer<typeof inline>;

export type ListItem = { type: "listItem"; content: Block[] };
export type TableCell = {
  type: "tableCell" | "tableHeader";
  attrs?: { colspan: number; rowspan: number };
  content: Block[];
};
export type TableRow = { type: "tableRow"; content: TableCell[] };
export type Block =
  | { type: "paragraph"; content?: Inline[] }
  | { type: "heading"; attrs: { level: 2 | 3 }; content?: Inline[] }
  | { type: "bulletList"; content: ListItem[] }
  | { type: "orderedList"; attrs?: { start: number }; content: ListItem[] }
  | { type: "blockquote"; content: Block[] }
  | { type: "table"; content: TableRow[] }
  | { type: "image"; attrs: ImageUse };

const blocks: z.ZodType<Block[]> = z.lazy(() => z.array(block).max(2000));
const listItem = z.object({ type: z.literal("listItem"), content: blocks });
const span = z.int().min(1).max(50).default(1);
const tableCell = z.object({
  type: z.enum(["tableCell", "tableHeader"]),
  attrs: z.object({ colspan: span, rowspan: span }).optional(),
  content: blocks,
});
const tableRow = z.object({ type: z.literal("tableRow"), content: z.array(tableCell).max(50) });

const block = z.discriminatedUnion("type", [
  z.object({ type: z.literal("paragraph"), content: z.array(inline).optional() }),
  z.object({
    type: z.literal("heading"),
    attrs: z.object({ level: z.union([z.literal(2), z.literal(3)]) }),
    content: z.array(inline).optional(),
  }),
  z.object({ type: z.literal("bulletList"), content: z.array(listItem) }),
  z.object({
    type: z.literal("orderedList"),
    attrs: z.object({ start: z.int().min(0).max(100_000).default(1) }).optional(),
    content: z.array(listItem),
  }),
  z.object({ type: z.literal("blockquote"), content: blocks }),
  z.object({ type: z.literal("table"), content: z.array(tableRow).max(500) }),
  z.object({ type: z.literal("image"), attrs: imageUse }),
]);

export const richText = z.object({
  type: z.literal("doc"),
  content: blocks.default([]),
});
export type RichTextDoc = { type: "doc"; content: Block[] };

/** For the owner, when the check refuses a text. */
export const cannotKeep =
  "Some of this cannot be saved. Undo your last paste, or remove what you added last.";

export const emptyRichText = (): RichTextDoc => ({ type: "doc", content: [] });

/** Every block, also those inside lists, quotes and tables. */
function* allBlocks(list: readonly Block[]): Generator<Block> {
  for (const item of list) {
    yield item;
    if (item.type === "blockquote") yield* allBlocks(item.content);
    if (item.type === "bulletList" || item.type === "orderedList") {
      for (const { content } of item.content) yield* allBlocks(content);
    }
    if (item.type === "table") {
      for (const row of item.content) {
        for (const { content } of row.content) yield* allBlocks(content);
      }
    }
  }
}

export function imagesIn(doc: RichTextDoc): ImageUse[] {
  return [...allBlocks(doc.content)].flatMap((item) =>
    item.type === "image" ? [item.attrs] : [],
  );
}

/** True when there is nothing for a reader to see. */
export function isEmptyRichText(doc: RichTextDoc): boolean {
  for (const item of allBlocks(doc.content)) {
    if (item.type === "image") return false;
    if (
      (item.type === "paragraph" || item.type === "heading") &&
      item.content?.some((part) => part.type === "text" && part.text.trim() !== "")
    ) {
      return false;
    }
  }
  return true;
}
