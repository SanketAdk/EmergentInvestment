import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { Block, RichTextDoc } from "@/lib/rich-text/schema";
import { samplePdf } from "../../../scripts/sample-pdf.mts";
import { dayInKathmandu } from "./dates";
import { checkDraft, hasDamagedText, imagesOf, type ItemDraft, newDraft, readStored, splitTags } from "./draft";
import { pdfFileName } from "./file-name";
import type { ItemKind } from "./kinds";
import { megabytes, pdfRequest, startsLikePdf } from "./pdf-rules";
import { itemState } from "./state";

const full: ItemDraft = {
  ...newDraft("TEST", "2026-12-29"),
  summary: "TEST summary",
  fileId: randomUUID(),
};
const problemsOf = (item: unknown, complete: boolean, kind: ItemKind = "document") => {
  const checked = checkDraft(item, { kind, complete });
  return "problems" in checked ? Object.keys(checked.problems).sort() : [];
};

describe("a draft of research", () => {
  it("may be unfinished, but cannot be published like that", () => {
    const empty = newDraft("TEST", "");
    expect(problemsOf(empty, false)).toEqual([]);
    expect(problemsOf(empty, true)).toEqual(["date", "file", "summary"]);
    expect(problemsOf(full, true)).toEqual([]);
  });

  it("needs words for a cover image before it is published, unless it is decorative", () => {
    const cover = { mediaId: randomUUID(), alt: "", decorative: false };
    expect(problemsOf({ ...full, cover }, false)).toEqual([]);
    expect(problemsOf({ ...full, cover }, true)).toEqual(["cover"]);
    expect(problemsOf({ ...full, cover: { ...cover, decorative: true } }, true)).toEqual([]);
  });

  it("names each wrong field", () => {
    const wrong = {
      ...full,
      title: " ",
      date: "2026-02-31",
      tags: Array.from({ length: 13 }, (_, number) => `tag ${number}`),
      fileId: "../x",
    };
    expect(problemsOf(wrong, false)).toEqual(["date", "fileId", "tags", "title"]);
    expect(problemsOf(null, false)).toEqual(["item"]);
  });

  it("is never published while it holds a text that still has to be written", () => {
    const waiting = "[PLACEHOLDER: TEST words]";
    for (const field of ["title", "summary", "category", "titleNe", "summaryNe"]) {
      expect(problemsOf({ ...full, [field]: waiting }, false), field).toEqual([]);
      expect(problemsOf({ ...full, [field]: waiting }, true), field).toEqual(["item"]);
    }
    expect(problemsOf({ ...full, tags: [waiting] }, true)).toEqual(["item"]);
  });

  it("reads anything that is stored without breaking", () => {
    for (const stored of [null, "x", [], { title: 1, tags: "x", cover: {}, fileId: "x" }]) {
      expect(readStored(stored)).toEqual(newDraft("", ""));
    }
    expect(readStored(full)).toEqual(full);
  });

  it("takes tags apart, without empty ones or repeats", () => {
    expect(splitTags(" energy, , banks ,energy,")).toEqual(["energy", "banks", "energy"]);
    const checked = checkDraft({ ...full, tags: ["energy", "banks", "energy"] }, { kind: "document", complete: false });
    expect("draft" in checked && checked.draft.tags).toEqual(["energy", "banks"]);
  });
});

describe("an article", () => {
  const text = (...content: Block[]): RichTextDoc => ({ type: "doc", content });
  const words = (value: string): Block => ({
    type: "paragraph",
    content: [{ type: "text", text: value }],
  });
  const image = (alt: string): Block => ({
    type: "image",
    attrs: { mediaId: randomUUID(), alt, decorative: false },
  });
  const article: ItemDraft = { ...full, fileId: null, body: text(words("TEST")) };

  it("needs a text and no PDF, and may have both", () => {
    expect(problemsOf(article, true, "article")).toEqual([]);
    expect(problemsOf({ ...article, fileId: randomUUID() }, true, "article")).toEqual([]);
    for (const body of [null, text(), text(words("  "))]) {
      expect(problemsOf({ ...article, body }, false, "article")).toEqual([]);
      expect(problemsOf({ ...article, body }, true, "article")).toEqual(["body"]);
    }
  });

  it("needs a Nepali title with a Nepali text, and words for every image", () => {
    const bodyNe = text(words("परीक्षण"));
    expect(problemsOf({ ...article, bodyNe }, true, "article")).toEqual(["titleNe"]);
    expect(problemsOf({ ...article, bodyNe, titleNe: "परीक्षण" }, true, "article")).toEqual([]);
    expect(problemsOf({ ...article, body: text(image("")) }, true, "article")).toEqual(["body"]);
    expect(problemsOf({ ...article, body: text(image("TEST")) }, true, "article")).toEqual([]);
  });

  it("is never published while its text still has to be written", () => {
    const waiting = text(words("[PLACEHOLDER: TEST words]"));
    expect(problemsOf({ ...article, body: waiting }, true, "article")).toEqual(["item"]);
    expect(problemsOf({ ...article, bodyNe: waiting, titleNe: "परीक्षण" }, true, "article")).toEqual(["item"]);
    expect(problemsOf({ ...article, body: waiting }, false, "article")).toEqual([]);
  });

  it("is refused with an unsafe text, also as a draft", () => {
    const link = { type: "link", attrs: { href: "javascript:alert(1)" } };
    const unsafe = [
      { type: "doc", content: [{ type: "script" }] },
      text({ type: "paragraph", content: [{ type: "text", text: "x", marks: [link] }] } as Block),
      "<script>",
    ];
    for (const body of unsafe) {
      expect(problemsOf({ ...article, body }, false, "article")).toEqual(["body"]);
    }
    expect(problemsOf({ ...article, body: text(words("x".repeat(49_000)), ...Array(9).fill(words("x".repeat(49_000)))) }, false, "article")).toEqual(["item"]);
  });

  it("keeps no text for a PDF, where nobody would see it", () => {
    const checked = checkDraft({ ...article, fileId: randomUUID() }, { kind: "document", complete: true });
    expect("draft" in checked && checked.draft).toMatchObject({ body: null, bodyNe: null });
  });

  it("finds every image, and says when a saved text is damaged", () => {
    const cover = { mediaId: randomUUID(), alt: "", decorative: true };
    const [one, two] = [image("one"), image("two")];
    const quote: Block = { type: "blockquote", content: [two] };
    expect(imagesOf({ cover, body: text(one), bodyNe: text(quote) })).toHaveLength(3);
    expect(hasDamagedText(article)).toBe(false);
    // From before there were articles.
    expect(hasDamagedText({ title: "TEST" })).toBe(false);
    const damaged = { ...article, bodyNe: { type: "doc", content: [{ type: "script" }] } };
    expect(hasDamagedText(damaged)).toBe(true);
    expect(readStored(damaged)).toEqual({ ...article, bodyNe: null });
  });
});

describe("the date", () => {
  it("is the day in Kathmandu, which begins at 18:15 the day before in UTC", () => {
    expect(dayInKathmandu("2026-12-28T18:14:59Z")).toBe("2026-12-28");
    expect(dayInKathmandu("2026-12-28T18:15:00Z")).toBe("2026-12-29");
  });

  it("decides between live and hidden until then", () => {
    const item = { status: "published", published_at: "2026-12-28T18:15:00Z" };
    const at = (time: string, latest = true) => itemState(item, latest, new Date(time));
    expect(at("2026-12-28T18:14:59Z")).toBe("scheduled");
    expect(at("2026-12-28T18:14:59Z", false)).toBe("scheduled-changed");
    expect(at("2026-12-28T18:15:00Z")).toBe("live");
    expect(at("2026-12-28T18:15:00Z", false)).toBe("changed");
    expect(itemState({ ...item, status: "draft" }, true)).toBe("draft");
  });
});

describe("the name of a saved PDF", () => {
  it("comes from the title, without what a file name cannot have", () => {
    expect(pdfFileName("Banks in Nepal 2026")).toBe("Banks in Nepal 2026.pdf");
    expect(pdfFileName(' ..Banks: "A/B" \\ <x>?\n*|  end. ')).toBe("Banks A B x end.pdf");
    // It would show the ending turned round.
    expect(pdfFileName("TEST \u202Efdp.exe")).toBe("TEST fdp.exe.pdf");
    for (const title of ["", " . ", "///"]) expect(pdfFileName(title)).toBe("document.pdf");
  });

  it("keeps Nepali, and cuts a long title between letters", () => {
    expect(pdfFileName("नेपालका बैंकहरू")).toBe("नेपालका बैंकहरू.pdf");
    const long = pdfFileName("कि".repeat(200));
    expect(Buffer.byteLength(long)).toBeLessThanOrEqual(200);
    expect(long).toMatch(/^(कि)+\.pdf$/);
  });
});

describe("the check of a PDF", () => {
  it("looks at the first bytes only", () => {
    expect(startsLikePdf(samplePdf())).toBe(true);
    for (const text of ["", "%PDF", "<html>%PDF-", " %PDF-1.4"]) {
      expect(startsLikePdf(Buffer.from(text)), text).toBe(false);
    }
  });

  it("accepts only a path that the server made, and shortens the owner's file name", () => {
    const finish = { do: "finish", item: randomUUID(), path: `${randomUUID()}.pdf`, name: "a.pdf" };
    expect(pdfRequest.safeParse(finish).success).toBe(true);
    for (const path of ["x.pdf", `../${finish.path}`, `${finish.path}/x`, finish.path.replace("pdf", "png")]) {
      expect(pdfRequest.safeParse({ ...finish, path }).success, path).toBe(false);
    }
    expect(pdfRequest.parse({ ...finish, name: "a".repeat(500) })).toMatchObject({
      name: "a".repeat(200),
    });
  });

  it("says sizes in MB", () => {
    expect(megabytes(2_440_000)).toBe("2.4 MB");
    expect(megabytes(812_300_000)).toBe("812 MB");
  });
});
