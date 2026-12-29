import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { samplePdf } from "../../../scripts/sample-pdf.mts";
import { dayInKathmandu } from "./dates";
import { checkDraft, type ItemDraft, newDraft, readStored, splitTags } from "./draft";
import { pdfFileName } from "./file-name";
import { megabytes, pdfRequest, startsLikePdf } from "./pdf-rules";
import { itemState } from "./state";

const full: ItemDraft = {
  ...newDraft("TEST", "2026-12-29"),
  summary: "TEST summary",
  fileId: randomUUID(),
};
const problemsOf = (item: unknown, complete: boolean) => {
  const checked = checkDraft(item, { complete });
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

  it("reads anything that is stored without breaking", () => {
    for (const stored of [null, "x", [], { title: 1, tags: "x", cover: {}, fileId: "x" }]) {
      expect(readStored(stored)).toEqual(newDraft("", ""));
    }
    expect(readStored(full)).toEqual(full);
  });

  it("takes tags apart, without empty ones or repeats", () => {
    expect(splitTags(" energy, , banks ,energy,")).toEqual(["energy", "banks", "energy"]);
    const checked = checkDraft({ ...full, tags: ["energy", "banks", "energy"] }, { complete: false });
    expect("draft" in checked && checked.draft.tags).toEqual(["energy", "banks"]);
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
