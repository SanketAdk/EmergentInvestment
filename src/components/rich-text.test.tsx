import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { isEmptyRichText, richText } from "@/lib/rich-text/schema";
import { RichText } from "./rich-text";

const mediaId = "00000000-0000-4000-8000-000000000001";
const images = { [mediaId]: { src: "/test.png", width: 40, height: 30 } };

const text = (value: string, marks?: unknown[]) => ({ type: "text", text: value, marks });
const paragraph = (...content: unknown[]) => ({ type: "paragraph", content });
const doc = (...content: unknown[]) => ({ type: "doc", content });
const link = (href: string) => ({ type: "link", attrs: { href } });

function draw(raw: unknown, underHeading = false): string {
  return renderToStaticMarkup(
    <RichText doc={richText.parse(raw)} images={images} underHeading={underHeading} />,
  );
}

describe("rich text", () => {
  it("draws every allowed kind", () => {
    const html = draw(
      doc(
        { type: "heading", attrs: { level: 2 }, content: [text("Heading")] },
        { type: "heading", attrs: { level: 3 }, content: [text("Small")] },
        paragraph(text("bold", [{ type: "bold" }]), { type: "hardBreak" }, text("it", [{ type: "italic" }])),
        paragraph(text("site", [link("https://example.com")]), text("page", [link("/about")])),
        { type: "bulletList", content: [{ type: "listItem", content: [paragraph(text("one"))] }] },
        {
          type: "orderedList",
          attrs: { start: 3 },
          content: [{ type: "listItem", content: [paragraph(text("three"))] }],
        },
        { type: "blockquote", content: [paragraph(text("quote"))] },
        {
          type: "table",
          content: [
            {
              type: "tableRow",
              content: [
                { type: "tableHeader", attrs: { colspan: 2, rowspan: 1 }, content: [paragraph(text("head"))] },
                { type: "tableCell", content: [paragraph(text("cell"))] },
              ],
            },
          ],
        },
        { type: "image", attrs: { mediaId, alt: "A test image", decorative: false } },
      ),
    );
    for (const part of [
      "<h2", "<h3", "<strong>bold</strong>", "<br/>", "<em>it</em>", 'href="https://example.com"',
      'href="/about"', "<ul", 'start="3"', "<blockquote", 'colSpan="2"', "<td", 'alt="A test image"',
    ]) {
      expect(html.toLowerCase(), part).toContain(part.toLowerCase());
    }
  });

  it("moves headings down one level under a section heading", () => {
    const html = draw(doc({ type: "heading", attrs: { level: 3 }, content: [text("x")] }), true);
    expect(html).toContain("<h4");
  });

  it("gives a decorative image an empty description, and skips a missing one", () => {
    const image = (id: string) => ({
      type: "image",
      attrs: { mediaId: id, alt: "unused", decorative: true },
    });
    expect(draw(doc(image(mediaId)))).toContain('alt=""');
    expect(draw(doc(image("00000000-0000-4000-8000-000000000002")))).not.toContain("<img");
  });

  it("knows when there is nothing to read", () => {
    expect(isEmptyRichText(richText.parse(doc()))).toBe(true);
    expect(isEmptyRichText(richText.parse(doc(paragraph(text("  ")))))).toBe(true);
    expect(isEmptyRichText(richText.parse(doc(paragraph(text("x")))))).toBe(false);
  });
});

describe("hostile rich text is harmless", () => {
  it("shows pasted tags as plain words", () => {
    const html = draw(doc(paragraph(text('<script>alert(1)</script><img src=x onerror="alert(1)">'))));
    expect(html).not.toContain("<script");
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;script&gt;");
  });

  it.each(["javascript:alert(1)", "JAVASCRIPT:alert(1)", "java\nscript:alert(1)", "data:text/html,x", "//evil.example.com"])(
    "refuses the link %j",
    (href) => {
      expect(richText.safeParse(doc(paragraph(text("x", [link(href)])))).success).toBe(false);
    },
  );

  it("drops event attributes, styles and classes", () => {
    const attrs = { href: "https://example.com", onclick: "alert(1)", style: "x", class: "evil", target: "_blank" };
    const html = draw(
      doc(
        { ...paragraph(text("x", [{ type: "link", attrs }])), attrs: { onclick: "alert(1)" } },
        { type: "image", attrs: { mediaId, alt: "x", decorative: false, src: "javascript:x", onerror: "alert(1)" } },
      ),
    );
    expect(html).not.toMatch(/onclick|onerror|javascript|evil|_blank|alert/);
  });

  it.each(["script", "iframe", "html", "codeBlock", "__proto__", "constructor"])(
    "refuses a block of the kind %j",
    (type) => {
      expect(richText.safeParse(doc({ type, content: [text("x")] })).success).toBe(false);
    },
  );

  it("refuses unknown formatting and other heading levels", () => {
    expect(richText.safeParse(doc(paragraph(text("x", [{ type: "style" }])))).success).toBe(false);
    const big = { type: "heading", attrs: { level: 1 }, content: [text("x")] };
    expect(richText.safeParse(doc(big)).success).toBe(false);
  });
});
