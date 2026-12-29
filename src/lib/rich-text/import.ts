import { isSafeLink } from "@/lib/links";
import type { Block, Inline, ListItem, Mark, RichTextDoc, TableCell, TableRow } from "./schema";

/*
 * Turns the parts of an HTML page into our own rich text. It copies words, and
 * only the formatting that we know. Nothing from the file is ever run, loaded or
 * put on a page as HTML. The server checks the result again when it is saved.
 */

/** What is used here of a browser's Node, so that the tests need no browser. */
export type SourceNode = {
  nodeType: number;
  nodeName: string;
  textContent: string | null;
  childNodes: ArrayLike<SourceNode>;
  getAttribute?: (name: string) => string | null;
};

export type Imported = {
  doc: RichTextDoc;
  /** The main heading at the top, which is not in `doc`: the page shows the title. */
  heading: string;
  /** What was left out or changed, in words for the owner. */
  dropped: string[];
};

const kinds = {
  image: (n: number) =>
    `${n === 1 ? "1 image" : `${n} images`}. Add images yourself with the “Image” button.`,
  script: (n: number) => (n === 1 ? "1 script." : `${n} scripts.`),
  embed: (n: number) =>
    `${n === 1 ? "1 embedded part" : `${n} embedded parts`}, such as a video or a formula.`,
  control: (n: number) => `${n === 1 ? "1 form field or button" : `${n} form fields or buttons`}.`,
  hidden: (n: number) => `${n === 1 ? "1 part that was hidden" : `${n} parts that were hidden`} in the file.`,
  link: (n: number) =>
    `The address of ${n === 1 ? "1 link" : `${n} links`} that would not work here. The words were kept.`,
  line: (n: number) => (n === 1 ? "1 dividing line." : `${n} dividing lines.`),
  format: () =>
    "Formatting that this site does not have, such as underline, strikethrough or code. The words were kept.",
} satisfies Record<string, (count: number) => string>;
type Dropped = keyof typeof kinds;

const set = (names: string) => new Set(names.split(" "));
/** Left out with everything inside. */
const leftOut: Record<Exclude<Dropped, "hidden" | "link" | "line" | "format">, Set<string>> = {
  image: set("IMG PICTURE SVG CANVAS"),
  script: set("SCRIPT"),
  embed: set("IFRAME FRAME FRAMESET OBJECT EMBED VIDEO AUDIO MATH"),
  control: set("INPUT BUTTON SELECT TEXTAREA"),
};
/** Never part of the text, so not worth a word. */
const silent = set("HEAD STYLE LINK META TITLE BASE TEMPLATE NOSCRIPT");
/** These start on a line of their own. */
const containers = set(
  "BODY DIV P SECTION ARTICLE MAIN HEADER FOOTER ASIDE NAV FIGURE FIGCAPTION ADDRESS CENTER DETAILS SUMMARY DL DT DD FORM FIELDSET LEGEND LI CAPTION THEAD TBODY TFOOT TR TD TH HTML",
);
const unknownFormat = set("U S DEL STRIKE INS CODE KBD SAMP SUB SUP MARK");

const isElement = (node: SourceNode) => node.nodeType === 1;
const isText = (node: SourceNode) => node.nodeType === 3;
const nameOf = (node: SourceNode) => node.nodeName.toUpperCase();
const childrenOf = (node: SourceNode) => Array.from(node.childNodes);
const attribute = (node: SourceNode, name: string) => node.getAttribute?.(name) ?? null;

function isHidden(node: SourceNode): boolean {
  return (
    attribute(node, "hidden") !== null ||
    /(?:display\s*:\s*none|visibility\s*:\s*hidden)/i.test(attribute(node, "style") ?? "")
  );
}

/** Without spaces at the ends or twice in a row, and without empty pieces. */
function tidy(line: readonly Inline[]): Inline[] {
  const out: Inline[] = [];
  for (const part of line) {
    const last = out.at(-1);
    if (part.type === "hardBreak") {
      if (last) out.push(part);
      continue;
    }
    const startsLine = !last || last.type === "hardBreak" || last.text.endsWith(" ");
    const text = startsLine ? part.text.replace(/^ +/, "") : part.text;
    if (text) out.push({ ...part, text });
  }
  for (let last = out.at(-1); last; last = out.at(-1)) {
    if (last.type === "text") {
      const text = last.text.replace(/ +$/, "");
      if (text) {
        out[out.length - 1] = { ...last, text };
        break;
      }
    }
    out.pop();
  }
  return out;
}

/** The words of blocks on one line, for a heading. */
function asOneLine(blocks: readonly Block[]): Inline[] {
  const line = blocks.flatMap((block): Inline[] =>
    block.type === "paragraph" || block.type === "heading"
      ? [...(block.content ?? []), { type: "text", text: " " }]
      : [],
  );
  return tidy(line.map((part) => (part.type === "hardBreak" ? { type: "text", text: " " } : part)));
}

export function importNodes(root: SourceNode): Imported {
  const counts = new Map<Dropped, number>();
  const drop = (what: Dropped): void => {
    counts.set(what, (counts.get(what) ?? 0) + 1);
  };
  let heading = "";

  function readBlocks(nodes: readonly SourceNode[], isTop = false): Block[] {
    const out: Block[] = [];
    let line: Inline[] = [];
    const endLine = () => {
      const content = tidy(line);
      if (content.length > 0) out.push({ type: "paragraph", content });
      line = [];
    };
    const add = (block: Block | null) => {
      endLine();
      if (block) out.push(block);
    };

    function walk(list: readonly SourceNode[], marks: Mark[]): void {
      for (const node of list) {
        if (isText(node)) {
          const text = (node.textContent ?? "").replace(/[ \t\r\n\f]+/g, " ");
          if (text) line.push(marks.length > 0 ? { type: "text", text, marks } : { type: "text", text });
        } else if (isElement(node)) element(node, marks);
      }
    }

    const withMark = (marks: Mark[], mark: Mark) => [
      ...marks.filter(({ type }) => type !== mark.type),
      mark,
    ];

    function element(node: SourceNode, marks: Mark[]): void {
      const name = nameOf(node);
      if (silent.has(name)) return;
      for (const [what, names] of Object.entries(leftOut)) {
        if (names.has(name)) return drop(what as Dropped);
      }
      if (isHidden(node)) return drop("hidden");

      const inside = childrenOf(node);
      switch (name) {
        case "BR":
          return void line.push({ type: "hardBreak" });
        case "HR":
          drop("line");
          return endLine();
        case "B":
        case "STRONG":
          return walk(inside, withMark(marks, { type: "bold" }));
        case "I":
        case "EM":
          return walk(inside, withMark(marks, { type: "italic" }));
        case "A":
          return walk(inside, linkOf(node, marks));
        case "H1":
        case "H2":
        case "H3":
        case "H4":
        case "H5":
        case "H6": {
          endLine();
          const content = asOneLine(readBlocks(inside));
          if (content.length === 0) return;
          if (name === "H1" && isTop && out.length === 0 && !heading) {
            heading = content.map((part) => (part.type === "text" ? part.text : " ")).join("");
            return;
          }
          const level = name === "H1" || name === "H2" ? 2 : 3;
          return void out.push({ type: "heading", attrs: { level }, content });
        }
        case "UL":
        case "OL":
          return add(listOf(name, node));
        case "BLOCKQUOTE": {
          const content = readBlocks(inside);
          return add(content.length > 0 ? { type: "blockquote", content } : null);
        }
        case "TABLE":
          return table(node);
        case "PRE":
          drop("format");
          return preformatted(node);
      }
      if (unknownFormat.has(name)) drop("format");
      if (!containers.has(name)) return walk(inside, marks);
      endLine();
      walk(inside, marks);
      endLine();
    }

    /** Only a full address: "/about" or "page.html" meant a page of another site. */
    function linkOf(node: SourceNode, marks: Mark[]): Mark[] {
      const href = attribute(node, "href")?.trim();
      if (!href) return marks;
      if (href.startsWith("/") || href.length > 2000 || !isSafeLink(href)) {
        drop("link");
        return marks;
      }
      return withMark(marks, { type: "link", attrs: { href } });
    }

    /**
     * Line breaks and the spaces that indent a line count here, unlike everywhere
     * else. Our pages show this as an ordinary paragraph, where a browser hides
     * ordinary spaces after a line break, so they become non-breaking ones.
     */
    function preformatted(node: SourceNode): void {
      endLine();
      const lines = (node.textContent ?? "").replace(/\r\n?/g, "\n").replace(/^\n|\s+$/g, "").split("\n");
      lines.forEach((words, index) => {
        const text = words.replace(/^[ \t]+/, (indent) =>
          indent.replace(/\t/g, "    ").replace(/ /g, "\u00a0"),
        );
        if (index > 0) line.push({ type: "hardBreak" });
        if (text) line.push({ type: "text", text });
      });
      endLine();
    }

    function table(node: SourceNode): void {
      endLine();
      const rows: TableRow[] = [];
      const visit = (part: SourceNode) => {
        for (const child of childrenOf(part)) {
          if (!isElement(child)) continue;
          if (isHidden(child)) {
            drop("hidden");
            continue;
          }
          const name = nameOf(child);
          if (["THEAD", "TBODY", "TFOOT"].includes(name)) visit(child);
          else if (name === "TR") {
            const cells = childrenOf(child).filter((cell) => ["TD", "TH"].includes(nameOf(cell)));
            if (cells.length > 0) rows.push({ type: "tableRow", content: cells.map(cellOf) });
          } else if (name === "CAPTION") out.push(...readBlocks(childrenOf(child)));
        }
      };
      visit(node);
      if (rows.length > 0) out.push({ type: "table", content: rows });
    }

    walk(nodes, []);
    endLine();
    return out;
  }

  function cellOf(cell: SourceNode): TableCell {
    const span = (name: string) => {
      const value = Number.parseInt(attribute(cell, name) ?? "", 10);
      return value >= 1 ? Math.min(value, 50) : 1;
    };
    if (isHidden(cell)) drop("hidden");
    // The cell itself stays, so that the table keeps its shape.
    const content = isHidden(cell) ? [] : readBlocks(childrenOf(cell));
    return {
      type: nameOf(cell) === "TH" ? "tableHeader" : "tableCell",
      attrs: { colspan: span("colspan"), rowspan: span("rowspan") },
      content: content.length > 0 ? content : [{ type: "paragraph" }],
    };
  }

  function listOf(name: string, node: SourceNode): Block | null {
    const items: ListItem[] = [];
    for (const child of childrenOf(node)) {
      if (isElement(child) && isHidden(child)) {
        drop("hidden");
        continue;
      }
      const content = readBlocks(isElement(child) && nameOf(child) === "LI" ? childrenOf(child) : [child]);
      const [first] = content;
      if (!first) continue;
      const last = items.at(-1);
      // A list directly inside a list belongs to the item above it.
      if (last && isElement(child) && ["UL", "OL"].includes(nameOf(child))) {
        last.content.push(...content);
        continue;
      }
      // The editor needs every item to begin with a paragraph.
      if (first.type === "heading") content[0] = { type: "paragraph", content: first.content };
      else if (first.type !== "paragraph") content.unshift({ type: "paragraph" });
      items.push({ type: "listItem", content });
    }
    if (items.length === 0) return null;
    if (name === "UL") return { type: "bulletList", content: items };
    const start = Number.parseInt(attribute(node, "start") ?? "", 10);
    return {
      type: "orderedList",
      attrs: { start: start >= 0 && start <= 100_000 ? start : 1 },
      content: items,
    };
  }

  const content = readBlocks([root], true);
  return {
    doc: { type: "doc", content },
    heading,
    dropped: [...counts].map(([what, count]) => kinds[what](count)),
  };
}
