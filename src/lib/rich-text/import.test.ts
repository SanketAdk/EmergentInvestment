import { describe, expect, it } from "vitest";
import { importNodes, type SourceNode } from "./import";
import { type Block, richText } from "./schema";

/* Small trees made by hand, as DOMParser would make them. The browser tests use real files. */

const text = (value: string): SourceNode => ({
  nodeType: 3,
  nodeName: "#text",
  textContent: value,
  childNodes: [],
});
type Inside = SourceNode | string;
function tag(name: string, attributes: Record<string, string>, ...inside: Inside[]): SourceNode {
  const childNodes = inside.map((part) => (typeof part === "string" ? text(part) : part));
  return {
    nodeType: 1,
    nodeName: name.toUpperCase(),
    textContent: childNodes.map((node) => node.textContent ?? "").join(""),
    childNodes,
    getAttribute: (wanted) => attributes[wanted] ?? null,
  };
}
const plain = (name: string, ...inside: Inside[]) => tag(name, {}, ...inside);
const read = (...inside: Inside[]) => importNodes(plain("body", ...inside));
const blocks = (...inside: Inside[]) => read(...inside).doc.content;
const words = (value: string, ...marks: object[]) =>
  marks.length > 0 ? { type: "text", text: value, marks } : { type: "text", text: value };
const paragraph = (...content: object[]) => ({ type: "paragraph", content });

describe("importing a text", () => {
  it("keeps words and known formatting, and tidies spaces", () => {
    expect(
      blocks(
        "\n ",
        plain("p", "  One\n  ", plain("strong", "two ", plain("em", "three")), " ", plain("br"), " four "),
        "loose",
      ),
    ).toEqual([
      paragraph(
        words("One "),
        words("two ", { type: "bold" }),
        words("three", { type: "bold" }, { type: "italic" }),
        words(" "),
        { type: "hardBreak" },
        words("four"),
      ),
      paragraph(words("loose")),
    ]);
  });

  it("takes the main heading at the top apart, and fits the others", () => {
    const { heading, doc } = read(
      plain("div", plain("h1", "Main ", plain("b", "title"))),
      plain("h2", "Two"),
      plain("h1", "Another"),
      plain("h5", "Five"),
      plain("h3", " "),
    );
    expect(heading).toBe("Main title");
    expect(doc.content.map((block) => block.type === "heading" && block.attrs.level)).toEqual([2, 2, 3]);
  });

  it("keeps lists, and gives every item a paragraph first", () => {
    const [list] = blocks(
      tag(
        "ol",
        { start: "3" },
        "\n",
        plain("li", plain("p", "a"), plain("ul", plain("li", "b"))),
        plain("li", plain("blockquote", "c")),
        plain("li", " "),
        plain("ul", plain("li", "d")),
      ),
    );
    expect(list).toMatchObject({ type: "orderedList", attrs: { start: 3 } });
    const items = (list as Extract<Block, { type: "orderedList" }>).content;
    expect(items.map(({ content }) => content.map(({ type }) => type))).toEqual([
      ["paragraph", "bulletList"],
      ["paragraph", "blockquote", "bulletList"],
    ]);
  });

  it("keeps tables with their joined cells", () => {
    const [table] = blocks(
      plain(
        "table",
        plain("thead", plain("tr", tag("th", { colspan: "2" }, "head"))),
        plain("tbody", plain("tr", plain("td", "one"), tag("td", { rowspan: "0" })), plain("tr")),
      ),
    );
    expect(table).toEqual({
      type: "table",
      content: [
        {
          type: "tableRow",
          content: [
            { type: "tableHeader", attrs: { colspan: 2, rowspan: 1 }, content: [paragraph(words("head"))] },
          ],
        },
        {
          type: "tableRow",
          content: [
            { type: "tableCell", attrs: { colspan: 1, rowspan: 1 }, content: [paragraph(words("one"))] },
            { type: "tableCell", attrs: { colspan: 1, rowspan: 1 }, content: [{ type: "paragraph" }] },
          ],
        },
      ],
    });
  });

  it("always answers what the server's check accepts", () => {
    const { doc } = read(
      plain("ul", plain("table", plain("tr", plain("td", plain("ul", plain("li", plain("h1", "x"))))))),
      plain("pre", "a\n\n  b\n"),
      plain("custom-tag", "y"),
    );
    expect(richText.safeParse(doc).success).toBe(true);
    // Non-breaking, because a page hides ordinary spaces after a line break.
    expect(JSON.stringify(doc)).toContain("\u00a0\u00a0b");
  });
});

describe("what an import leaves out", () => {
  it("never keeps an image, a script or anything embedded, and says so", () => {
    const { doc, dropped } = read(
      plain("p", "a", tag("img", { src: "x", onerror: "alert(1)", "data-media-id": "1" }), plain("picture")),
      plain("script", "alert(1)"),
      plain("style", "body{}"),
      plain("svg", plain("script", "alert(2)")),
      tag("iframe", { src: "https://example.com" }),
      plain("form", "kept", plain("button", "Press")),
      plain("hr"),
    );
    expect(doc.content).toEqual([paragraph(words("a")), paragraph(words("kept"))]);
    expect(dropped).toHaveLength(5);
    expect(dropped.join(" ")).toMatch(/3 images.*1 script.*1 embedded part.*1 form field.*1 dividing line/);
  });

  it("keeps only full and safe addresses, and the words of the others", () => {
    const link = (href: string) => tag("a", { href }, "word");
    for (const href of [
      "javascript:alert(1)", "java\nscript:alert(1)", "data:text/html,x", "//evil.example.com",
      "/about", "page.html", "#top", `https://example.com/${"x".repeat(2000)}`,
    ]) {
      const { doc, dropped } = read(plain("p", link(href)));
      expect(doc.content, href).toEqual([paragraph(words("word"))]);
      expect(dropped.join(), href).toContain("1 link");
    }
    expect(blocks(plain("p", link("https://example.com")))).toEqual([
      paragraph(words("word", { type: "link", attrs: { href: "https://example.com" } })),
    ]);
  });

  it("leaves out what the file hid, and keeps the words of unknown formatting", () => {
    const { doc, dropped } = read(
      tag("p", { hidden: "" }, "secret"),
      tag("p", { style: "color:red; display : none" }, "secret"),
      plain("ul", tag("li", { hidden: "" }, "secret")),
      plain("table", tag("tr", { hidden: "" }, plain("td", "secret"))),
      plain("table", plain("tr", tag("td", { style: "visibility:hidden" }, "secret"))),
      plain("p", plain("u", "seen"), plain("span", " too")),
    );
    expect(JSON.stringify(doc)).not.toContain("secret");
    expect(doc.content.at(-1)).toEqual(paragraph(words("seen"), words(" too")));
    expect(dropped.join(" ")).toMatch(/5 parts that were hidden.*underline/);
  });
});
