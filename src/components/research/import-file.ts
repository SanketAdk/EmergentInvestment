import { type Imported, importNodes } from "@/lib/rich-text/import";
import { isEmptyRichText, richText } from "@/lib/rich-text/schema";

export const importTypes = ".md,.markdown,.html,.htm";

// An HTML file may hold its images inside. They are left out, but must be read past.
const mostBytes = 10 * 1024 * 1024;

/** A block with settings at the very top, as some Markdown programs write it. */
const settings = /^---[ \t]*\r?\n(?=[\w-]+[ \t]*:)[\s\S]*?\r?\n(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/;

/**
 * Reads an article from a file, in this browser. The page made by DOMParser is
 * never shown: it runs no scripts and loads nothing. Never throws.
 */
export async function importFile(file: File): Promise<Imported | { error: string }> {
  const isMarkdown = /\.(md|markdown)$/i.test(file.name);
  if (!isMarkdown && !/\.html?$/i.test(file.name)) {
    return { error: "Choose a Markdown file (.md) or an HTML file (.html)." };
  }
  if (file.size > mostBytes) return { error: "This file is larger than 10 MB." };
  try {
    let text: string;
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
    } catch {
      return { error: "This file cannot be read as text. Save it again as UTF-8, then try again." };
    }
    const hadSettings = isMarkdown && settings.test(text);
    if (isMarkdown) {
      const { Marked } = await import("marked");
      text = new Marked({ gfm: true }).parse(text.replace(settings, ""), { async: false });
    }
    const imported = importNodes(new DOMParser().parseFromString(text, "text/html").body);
    if (isEmptyRichText(imported.doc)) return { error: "There is no text in this file." };
    // The same check as on the server, so that a text that cannot be saved is refused now.
    const checked = richText.safeParse(imported.doc);
    if (!checked.success) {
      return { error: "This file is too long or too complicated to import. Import it in parts." };
    }
    const dropped = hadSettings
      ? ["The settings at the top of the file.", ...imported.dropped]
      : imported.dropped;
    return { ...imported, dropped, doc: checked.data };
  } catch {
    return { error: "This file could not be read. Check it, then try again." };
  }
}
