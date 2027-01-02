import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { degrees, PDFDocument, PDFName, PDFString, StandardFonts } from "@cantoo/pdf-lib";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { samplePdf } from "../../../scripts/sample-pdf.mts";
import { makeCopy } from "./copy";
import { printable } from "./letters";
import { openStates } from "./open-states";
import { PdfRefused } from "./refused";

/*
 * The judge is Poppler, another PDF program, and not the library that made the
 * copy. `pdfinfo`, `pdftotext` and `pdftoppm` must be installed.
 */

const password = "test-test-test-2345";
const mark = { name: "TEST Investor", date: "2 January 2027", number: "ABCD-2345" };
const folder = mkdtempSync(join(tmpdir(), "copies-"));
const samples = process.env.COPY_SAMPLES;
afterAll(() => rmSync(folder, { recursive: true }));

const ask = (program: string, file: string, secret?: string, ...more: string[]) =>
  spawnSync(program, [...(secret ? ["-upw", secret] : []), ...more, file, ...(program === "pdftotext" ? ["-"] : [])], {
    encoding: "latin1",
    maxBuffer: 50_000_000,
  });

function keep(name: string, bytes: Uint8Array): string {
  const file = join(folder, `${name}.pdf`);
  writeFileSync(file, bytes);
  return file;
}

async function withFont() {
  const doc = await PDFDocument.create();
  return { doc, font: await doc.embedFont(StandardFonts.Helvetica) };
}

const turns = [0, 90, 180, 270] as const;

const originals: Record<string, () => Promise<Uint8Array>> = {
  plain: async () => samplePdf(),
  turned: async () => {
    const { doc, font } = await withFont();
    for (const turn of turns) {
      const page = doc.addPage([500, 700]);
      page.drawText(`TEST page turned ${turn}`, { x: 60, y: 350, size: 20, font });
      page.setRotation(degrees(turn));
    }
    return doc.save();
  },
  "cropped and mixed": async () => {
    const { doc, font } = await withFont();
    const cropped = doc.addPage([700, 950]);
    cropped.drawText("TEST cropped", { x: 100, y: 500, size: 20, font });
    cropped.setCropBox(40, 120, 595, 800);
    for (const size of [[842, 1191], [298, 420], [960, 540]] as const) {
      doc.addPage([...size]).drawText("TEST size", { x: 50, y: 300, size: 20, font });
    }
    return doc.save();
  },
  "scanned, without text": async () => {
    const { doc } = await withFont();
    const page = doc.addPage([595, 842]);
    const grey = doc.context.stream(new Uint8Array(100 * 140).fill(200), {
      Type: "XObject", Subtype: "Image", Width: 100, Height: 140, ColorSpace: "DeviceGray", BitsPerComponent: 8,
    });
    page.node.setXObject(PDFName.of("Scan"), doc.context.register(grey));
    page.node.addContentStream(doc.context.register(doc.context.flateStream("q 595 0 0 842 0 0 cm /Scan Do Q")));
    return doc.save();
  },
  "with an open drawing state": async () => {
    const { doc, font } = await withFont();
    const page = doc.addPage([595, 842]);
    page.drawText("TEST open state", { x: 50, y: 700, size: 20, font });
    page.node.addContentStream(
      doc.context.register(doc.context.flateStream("q 0.2 0 0 0.2 300 300 cm q q")),
    );
    return doc.save();
  },
  signed: async () => {
    const { doc, font } = await withFont();
    const page = doc.addPage([595, 842]);
    page.drawText("TEST signed", { x: 50, y: 700, size: 20, font });
    const value = doc.context.register(
      doc.context.obj({ Type: "Sig", Filter: "Adobe.PPKLite", Contents: PDFString.of("TEST") }),
    );
    const field = doc.context.register(
      doc.context.obj({
        Type: "Annot", Subtype: "Widget", FT: "Sig", T: PDFString.of("TEST"), V: value, Rect: [0, 0, 0, 0], P: page.ref,
      }),
    );
    doc.catalog.set(PDFName.of("AcroForm"), doc.context.obj({ SigFlags: 3, Fields: [field] }));
    return doc.save();
  },
};

const names = {
  Latin: "TEST Investor",
  Nepali: "श्रीकृष्ण क्षेत्री (TEST)",
  "very long": "TEST Investor with an extremely long name, Managing Director of the TEST Example Company Private Limited, Kathmandu",
  odd: "TEST \u202e😀 (\\) \n %PDF <b>",
  empty: " ",
};

beforeAll(() => {
  // Without it this file would prove nothing, so it fails and does not skip.
  execFileSync("pdfinfo", ["-v"], { stdio: "ignore" });
  if (samples) mkdirSync(samples, { recursive: true });
});

describe.each(Object.keys(originals))("a copy of a PDF: %s", (kind) => {
  let original: string;
  let copy: string;
  beforeAll(async () => {
    const bytes = (await originals[kind]?.()) ?? new Uint8Array();
    original = keep(`${kind} original`, bytes);
    const made = await makeCopy(bytes, { ...mark, name: names.Nepali }, password);
    copy = keep(kind, made);
    if (samples) writeFileSync(join(samples, `${kind} - ${password}.pdf`), made);
  });

  it("opens with its password only, and is locked with AES-256", () => {
    for (const wrong of [undefined, password.replaceAll("-", ""), password.toUpperCase(), `${password} `]) {
      expect(ask("pdfinfo", copy, wrong).status, String(wrong)).not.toBe(0);
      expect(ask("pdftotext", copy, wrong).stdout).toBe("");
    }
    const { status, stdout, stderr } = ask("pdfinfo", copy, password);
    expect([status, stderr]).toEqual([0, ""]);
    expect(stdout).toMatch(/Encrypted:\s+yes \(print:yes copy:no change:no addNotes:no algorithm:AES-256\)/);
  });

  it("has the same pages and the same text", () => {
    const pages = (text: string) => /Pages:\s+(\d+)/.exec(text)?.[1];
    expect(pages(ask("pdfinfo", copy, password).stdout)).toBe(pages(ask("pdfinfo", original).stdout));
    expect(ask("pdftotext", copy, password).stdout).toBe(ask("pdftotext", original).stdout);
  });

  it("shows the line at the lower edge of every page, and the page above it", () => {
    const before = pictures(original);
    const after = pictures(copy, password);
    expect(after).toHaveLength(before.length);
    for (const [at, page] of after.entries()) {
      const plain = before[at];
      if (!plain) throw new Error("No such page");
      expect(page.width).toBe(plain.width);
      const strip = page.height - plain.height;
      expect(strip).toBeGreaterThan(2);
      expect(strip / page.height).toBeLessThan(0.05);
      // Dark letters in the strip, on its left half.
      expect(darkest(page, plain.height, page.height, 0, page.width / 2)).toBeLessThan(140);
      // What was dark is still dark, at most a pixel away: nothing is covered or moved.
      const lost = plain.grey.filter((grey, index) => {
        if (grey > 100) return false;
        const [left, top] = [index % plain.width, Math.floor(index / plain.width)];
        const near = [Math.max(0, top - 1), Math.min(plain.height, top + 2)] as const;
        return darkest(page, ...near, Math.max(0, left - 1), Math.min(plain.width, left + 2)) > 160;
      });
      expect(lost).toHaveLength(0);
      const changed = plain.grey.filter((grey, index) => Math.abs((page.grey[index] ?? 0) - grey) > 5).length;
      expect(changed).toBeGreaterThan(20);
      expect(changed / plain.grey.length).toBeLessThan(0.2);
    }
  });
});

type Picture = { width: number; height: number; grey: Uint8Array };

/** Every page, as Poppler draws it, in greys. */
function pictures(file: string, secret?: string): Picture[] {
  const out = spawnSync(
    "pdftoppm",
    ["-gray", "-cropbox", "-r", "72", ...(secret ? ["-upw", secret] : []), file],
    { maxBuffer: 100_000_000 },
  ).stdout;
  const found: Picture[] = [];
  for (let at = 0; at < out.length; ) {
    const [head = "", width, height] =
      /^P5\s(\d+)\s(\d+)\s255\s/.exec(out.subarray(at, at + 40).toString("latin1")) ?? [];
    if (!head) throw new Error("Not a picture");
    const size = Number(width) * Number(height);
    at += head.length;
    found.push({ width: Number(width), height: Number(height), grey: new Uint8Array(out.subarray(at, at + size)) });
    at += size;
  }
  return found;
}

function darkest({ width, grey }: Picture, top: number, bottom: number, left: number, right: number): number {
  let found = 255;
  for (let y = top; y < bottom; y++) {
    for (let x = left; x < right; x++) found = Math.min(found, grey[y * width + x] ?? 255);
  }
  return found;
}

describe("the name on a copy", () => {
  it.each(Object.entries(names))("may be %s", async (kind, name) => {
    const made = await makeCopy(samplePdf(), { ...mark, name }, password);
    const file = keep(`name ${kind}`, made);
    if (samples) writeFileSync(join(samples, `name ${kind} - ${password}.pdf`), made);
    expect(ask("pdfinfo", file, password).stderr).toBe("");
    expect(pictures(file, password)).toHaveLength(1);
  });

  it("keeps Nepali signs together, and replaces only what the font does not have", () => {
    expect(printable("श्रीकृष्ण क्षेत्री")).toBe("श्रीकृष्ण क्षेत्री");
    expect(printable("TEST 😀 名 É")).toBe("TEST ? ? É");
    expect(printable("a\u202eb\u0000\n c")).toBe("a b c");
  });
});

describe("a PDF that cannot be copied", () => {
  const reason = (bytes: Uint8Array) =>
    makeCopy(bytes, mark, password).then(
      () => "accepted",
      (error: unknown) => (error instanceof PdfRefused ? error.reason : `wrong error: ${String(error)}`),
    );

  it("is refused when it is locked already", async () => {
    expect(await reason(await makeCopy(samplePdf(), mark, password))).toBe("locked");
  });

  it("is refused when a part is missing, damaged, or not a PDF at all", async () => {
    const whole = (await originals.turned?.()) ?? new Uint8Array();
    for (const part of [0.3, 0.6, 0.95]) {
      expect(await reason(whole.subarray(0, Math.round(whole.length * part))), String(part)).toBe("damaged");
    }
    const other = Buffer.from(samplePdf());
    other.fill(0x20, other.indexOf("/Pages 2"), other.indexOf("/Pages 2") + 12);
    expect(await reason(other)).toBe("damaged");
    expect(await reason(Buffer.from("%PDF-1.7\nhello"))).toBe("damaged");
    expect(await reason(new Uint8Array())).toBe("damaged");
  });

  it("is never locked with a short password", async () => {
    await expect(makeCopy(samplePdf(), mark, "")).rejects.toThrow("real password");
  });
});

it.each([
  ["q Q", 0, 0],
  ["q q 1 0 0 1 2 2 cm Q", 0, 1],
  ["Q Q q", 2, 1],
  ["q (text \\) q Q Q) Tj /q gs % Q\nQ", 0, 0],
  ["q BI /W 1 ID \u0001 Q q Q\u0002 EI Q", 0, 0],
  ["<71> Tj q<</A 1>>q", 0, 2],
  ["q (never closed", 0, 1],
  ["q BI ID never closed", 0, 1],
  ["", 0, 0],
])("counts the open drawing states of %j", (commands, missing, open) => {
  expect(openStates(commands)).toEqual({ missing, open });
});
