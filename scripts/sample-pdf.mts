// Makes a real one-page PDF of any size, for tests and for trying uploads by hand:
//   node scripts/sample-pdf.mts 40 ~/large.pdf      about 40 MB
import { randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export function samplePdf(words = "Sample PDF, not research", bytes = 0): Buffer {
  const parts: Buffer[] = [];
  const starts: number[] = [];
  let length = 0;
  const add = (part: string | Buffer) => {
    const data = typeof part === "string" ? Buffer.from(part, "latin1") : part;
    parts.push(data);
    length += data.length;
  };
  const object = (...body: (string | Buffer)[]) => {
    starts.push(length);
    add(`${starts.length} 0 obj\n`);
    body.forEach(add);
    add("\nendobj\n");
  };
  const stream = (data: Buffer) =>
    [`<< /Length ${data.length} >>\nstream\n`, data, "\nendstream"] as const;

  add("%PDF-1.4\n");
  object("<< /Type /Catalog /Pages 2 0 R >>");
  object("<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
  object(
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 5 0 R",
    " /Resources << /Font << /F1 4 0 R >> >> >>",
  );
  object("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  object(...stream(Buffer.from(`BT /F1 24 Tf 60 760 Td (${words.replace(/[()\\]/g, "")}) Tj ET`)));
  // Nothing shows this. It only makes the file large, and does not shrink on the way.
  if (bytes > 0) object(...stream(randomBytes(bytes)));

  const table = length;
  const entry = (at: number) => `${String(at).padStart(10, "0")} 00000 n \n`;
  add(`xref\n0 ${starts.length + 1}\n0000000000 65535 f \n${starts.map(entry).join("")}`);
  add(`trailer\n<< /Size ${starts.length + 1} /Root 1 0 R >>\nstartxref\n${table}\n%%EOF\n`);
  return Buffer.concat(parts);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [size, path] = process.argv.slice(2);
  if (!Number(size) || !path) {
    console.error("Say the size in MB and the file: node scripts/sample-pdf.mts 40 large.pdf");
    process.exit(1);
  }
  writeFileSync(path, samplePdf(undefined, Number(size) * 1_000_000), { flag: "wx" });
  console.log(`Made ${path}`);
}
