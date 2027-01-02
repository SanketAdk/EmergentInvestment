import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Blob, Buffer as Run, Face, Font, shape } from "harfbuzzjs";

/*
 * Turns a line of text into the shapes of its letters, as drawing commands of a
 * PDF. HarfBuzz joins Nepali letters the right way, which a PDF program does not
 * do by itself. The font covers Latin and Devanagari. The shapes are drawn, not
 * written, so the mark adds nothing to the text that a reader searches or hears.
 */

/** The size of the font's own grid. */
export const unit = 1000;

let loaded: { font: Font; scale: number } | undefined;

function load() {
  if (!loaded) {
    // next.config.ts sends this file along with the code.
    const bytes = readFileSync(join(process.cwd(), "src/lib/pdf-copies/font/NotoSansDevanagari.ttf"));
    const face = new Face(new Blob(new Uint8Array(bytes)));
    loaded = { font: new Font(face), scale: unit / face.upem };
  }
  return loaded;
}

function shapeRun(font: Font, text: string) {
  const run = new Run();
  run.addText(text);
  run.guessSegmentProperties();
  shape(font, run);
  const places = run.getGlyphPositions();
  return run.getGlyphInfos().map(({ codepoint }, at) => ({ glyph: codepoint, place: places[at] }));
}

/** What the font cannot draw becomes "?", by whole letters as a reader sees them. */
export function printable(text: string): string {
  const { font } = load();
  const clean = text
    .normalize("NFC")
    .replace(/[\p{Cc}\u200e\u200f\u202a-\u202e\u2066-\u2069]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  return [...new Intl.Segmenter("ne").segment(clean)]
    .map(({ segment }) => (shapeRun(font, segment).some(({ glyph }) => glyph === 0) ? "?" : segment))
    .join("");
}

export type Outline = { path: string; width: number };

/** One line of text, starting at 0, in the size `unit`. */
export function outline(text: string): Outline {
  const { font, scale } = load();
  const parts: string[] = [];
  let pen = 0;
  // HarfBuzz shapes one script at a time, and a name may mix them.
  for (const [run] of text.matchAll(
    /[\p{Script=Devanagari}\u200c\u200d]+|[^\p{Script=Devanagari}\u200c\u200d]+/gu,
  )) {
    for (const { glyph, place } of shapeRun(font, run)) {
      const at = { x: pen + (place?.xOffset ?? 0), y: place?.yOffset ?? 0 };
      parts.push(toPdf(font.glyphToPath(glyph), at, scale));
      pen += place?.xAdvance ?? 0;
    }
  }
  return { path: parts.join("\n"), width: pen * scale };
}

export const number = (value: number): string => String(Math.round(value * 100) / 100);

/** HarfBuzz answers an SVG path. A PDF has the same lines, but no quadratic curves. */
function toPdf(path: string, at: { x: number; y: number }, scale: number): string {
  const commands: string[] = [];
  let [x, y] = [0, 0];
  const point = (px: number, py: number) => `${number((px + at.x) * scale)} ${number((py + at.y) * scale)}`;
  for (const [, letter, rest = ""] of path.matchAll(/([MLQCZ])([^MLQCZ]*)/g)) {
    const [a = 0, b = 0, c = 0, d = 0, e = 0, f = 0] = (rest.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
    switch (letter) {
      case "M":
      case "L":
        commands.push(`${point(a, b)} ${letter === "M" ? "m" : "l"}`);
        [x, y] = [a, b];
        break;
      case "C":
        commands.push(`${point(a, b)} ${point(c, d)} ${point(e, f)} c`);
        [x, y] = [e, f];
        break;
      case "Q":
        commands.push(
          `${point(x + (2 / 3) * (a - x), y + (2 / 3) * (b - y))} ${point(c + (2 / 3) * (a - c), d + (2 / 3) * (b - d))} ${point(c, d)} c`,
        );
        [x, y] = [c, d];
        break;
      default:
        commands.push("h");
    }
  }
  return commands.join("\n");
}
