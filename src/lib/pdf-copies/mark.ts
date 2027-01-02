import {
  decodePDFRawStream,
  PDFArray,
  type PDFDocument,
  PDFName,
  type PDFPage,
  PDFRawStream,
  type PDFRef,
} from "@cantoo/pdf-lib";
import { number, type Outline, outline, printable, unit } from "./letters";
import { look, type Look } from "./look";
import { openStates } from "./open-states";

export type Mark = { name: string; date: string; number: string };

/**
 * Draws the mark on every page: a pale slanted text over it, and a line in a
 * strip of its own below it. The page grows by that strip, so that the line
 * never covers anything.
 */
export function markPages(doc: PDFDocument, mark: Mark, how: Look = look): void {
  const { context } = doc;
  const who = `Copy for ${printable(mark.name) || "?"}`;
  const rest = `${mark.date}  |  No. ${mark.number}`;
  const lines = { one: outline(`${who}  |  ${rest}`), who: outline(who), rest: outline(rest) };
  // Stored once, and used by every page.
  const drawing = ({ path, width }: Outline) =>
    context.register(
      context.flateStream(`${path}\nf`, {
        Type: "XObject",
        Subtype: "Form",
        BBox: [-unit, -unit, width + unit, 2 * unit],
        Resources: {},
      }),
    );
  const see = (strength: number) =>
    context.register(context.obj({ Type: "ExtGState", ca: strength, BM: "Normal", SMask: "None" }));
  const shared: Shared = {
    lines,
    drawings: { EiCopyOne: drawing(lines.one), EiCopyWho: drawing(lines.who), EiCopyRest: drawing(lines.rest) },
    states: { EiCopySolid: see(1), EiCopyPale: see(how.strength) },
  };
  for (const page of doc.getPages()) markPage(doc, page, shared, how);
}

type Shared = {
  lines: { one: Outline; who: Outline; rest: Outline };
  drawings: Record<"EiCopyOne" | "EiCopyWho" | "EiCopyRest", PDFRef>;
  states: Record<"EiCopySolid" | "EiCopyPale", PDFRef>;
};

function markPage(doc: PDFDocument, page: PDFPage, { lines, drawings, states }: Shared, how: Look): void {
  const turn = ((page.getRotation().angle % 360) + 360) % 360;
  const box = page.getCropBox();
  const sideways = turn % 180 !== 0;
  // Width and height as a reader sees the page.
  const width = sideways ? box.height : box.width;
  const shownHeight = sideways ? box.width : box.height;

  const scale = Math.max(0.5, Math.min(width, shownHeight) / 595);
  const side = 14 * scale;
  const fits = ({ width: length }: Outline) => (width - 2 * side) / (length / unit);
  const rows =
    fits(lines.one) >= how.lineSize * 0.76 * scale
      ? ([["EiCopyOne", lines.one]] as const)
      : ([["EiCopyWho", lines.who], ["EiCopyRest", lines.rest]] as const);
  const size = Math.min(how.lineSize * scale, ...rows.map(([, line]) => fits(line)));
  const gap = size * 1.7;
  const strip = rows.length * gap + size * 0.5;

  growBelow(page, turn, strip);
  const { x, y, width: w, height: h } = page.getCropBox();
  const height = shownHeight + strip;
  // From the page as a reader sees it, to the page as it is stored.
  const seen =
    turn === 90
      ? [0, 1, -1, 0, x + w, y]
      : turn === 180
        ? [-1, 0, 0, -1, x + w, y + h]
        : turn === 270
          ? [0, -1, 1, 0, x, y + h]
          : [1, 0, 0, 1, x, y];

  const angle = Math.atan2(height, width);
  const length = Math.hypot(width, height) * 0.72 * how.size;
  const large = Math.min(length / (lines.who.width / unit), Math.min(width, height) * 0.12 * how.size);
  const small = Math.min(large * 0.6, length / (lines.rest.width / unit));
  const draw = (key: string, textSize: number, slant: number, left: number, up: number) => {
    const [cos, sin] = [Math.cos(slant) * (textSize / unit), Math.sin(slant) * (textSize / unit)];
    return `q ${[cos, sin, -sin, cos].map((n) => n.toFixed(7)).join(" ")} ${number(left)} ${number(up)} cm /${key} Do Q`;
  };
  /** With its middle in the middle of the page, moved `up` across its own line. */
  const slanted = (key: string, line: Outline, textSize: number, up: number) => {
    const half = ((line.width / unit) * textSize) / 2;
    return draw(
      key,
      textSize,
      angle,
      width / 2 - Math.cos(angle) * half - Math.sin(angle) * up,
      height / 2 - Math.sin(angle) * half + Math.cos(angle) * up,
    );
  };
  const commands = [
    `q ${seen.map(number).join(" ")} cm`,
    "q /EiCopyPale gs 0.5 g",
    slanted("EiCopyWho", lines.who, large, large * 0.2),
    slanted("EiCopyRest", lines.rest, small, -small * 1.3),
    "Q",
    `q /EiCopySolid gs 1 g 0 0 ${number(width)} ${number(strip)} re f 0.15 g`,
    ...rows.map(([key], row) => draw(key, size, 0, side, strip - (row + 1) * gap + size * 0.3)),
    "Q Q",
  ].join("\n");

  const { context } = doc;
  page.node.normalize();
  const { missing, open } = openStates(commandsOf(doc, page));
  page.node.wrapContentStreams(
    context.register(context.stream("q\n".repeat(missing + 1))),
    context.register(context.stream(`${"\nQ".repeat(open + 1)}\n`)),
  );
  page.node.addContentStream(context.register(context.flateStream(commands)));
  for (const [key, ref] of Object.entries(drawings)) page.node.setXObject(PDFName.of(key), ref);
  for (const [key, ref] of Object.entries(states)) page.node.setExtGState(PDFName.of(key), ref);
}

/** Adds room at the edge that a reader sees as the lower one. */
function growBelow(page: PDFPage, turn: number, strip: number): void {
  let { x, y, width, height } = page.getCropBox();
  if (turn === 90) width += strip;
  else if (turn === 180) height += strip;
  else if (turn === 270) {
    x -= strip;
    width += strip;
  } else {
    y -= strip;
    height += strip;
  }
  const paper = page.getMediaBox();
  const [left, bottom] = [Math.min(paper.x, x), Math.min(paper.y, y)];
  page.setMediaBox(
    left,
    bottom,
    Math.max(paper.x + paper.width, x + width) - left,
    Math.max(paper.y + paper.height, y + height) - bottom,
  );
  page.setCropBox(x, y, width, height);
}

function commandsOf(doc: PDFDocument, page: PDFPage): string {
  const contents = page.node.Contents();
  const streams = contents instanceof PDFArray ? contents.asArray() : contents ? [contents] : [];
  return streams
    .map((one) => {
      const stream = doc.context.lookup(one);
      return stream instanceof PDFRawStream
        ? Buffer.from(decodePDFRawStream(stream).decode()).toString("latin1")
        : "";
    })
    .join("\n");
}
