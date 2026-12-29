// Most systems allow 255 bytes for a name. A Nepali letter takes three.
const mostBytes = 180;
const size = (text: string) => new TextEncoder().encode(text).length;

/** The name a reader's copy of a PDF gets, made from the title of the item. */
export function pdfFileName(title: string): string {
  const clean = title
    .normalize("NFC")
    // Not allowed in a file name on one system or another, or not visible.
    .replace(/[\\/:*?"<>|]|\p{Cc}|\p{Cs}|[\u200e\u200f\u202a-\u202e\u2066-\u2069]/gu, " ")
    .replace(/\s+/g, " ");
  let name = "";
  // By whole letters as a reader sees them, so that no Nepali sign is cut off.
  for (const { segment } of new Intl.Segmenter("ne").segment(clean)) {
    if (size(name + segment) > mostBytes) break;
    name += segment;
  }
  // A dot at the start hides the file, and Windows drops one at the end.
  name = name.replace(/^[\s.]+|[\s.]+$/g, "");
  return `${name || "document"}.pdf`;
}
