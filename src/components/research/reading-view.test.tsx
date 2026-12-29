import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { RichTextDoc } from "@/lib/rich-text/schema";
import { ReadingView } from "./reading-view";
import { shareTargets } from "./share-links";

const text = (words: string): RichTextDoc => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text: words }] }],
});
const item = {
  title: "TEST title",
  date: "2001-03-09",
  summary: "TEST summary",
  category: "TEST category",
  tags: ["one", "two"],
  titleNe: "",
  summaryNe: "",
  cover: null,
  body: text("TEST body"),
  bodyNe: null,
  images: {},
  list: { href: "/insights", label: "All insights" },
};

describe("the reading page", () => {
  it("has one main heading, and a PDF link only when there is a PDF", () => {
    const html = renderToStaticMarkup(<ReadingView {...item} />);
    expect(html.match(/<h1/g)).toHaveLength(1);
    for (const part of ["9 March 2001", "TEST category", "TEST body", 'href="/insights"']) {
      expect(html).toContain(part);
    }
    expect(html).not.toContain("Download PDF");
    expect(renderToStaticMarkup(<ReadingView {...item} pdfHref="/files/1" />)).toContain("Download PDF");
  });

  it("shares only when it is given a public address", () => {
    expect(renderToStaticMarkup(<ReadingView {...item} />)).not.toMatch(/linkedin|Copy link/i);
    const html = renderToStaticMarkup(
      <ReadingView {...item} shareAddress="https://example.com/insights/x" />,
    );
    for (const name of ["LinkedIn", "Facebook", "X"]) {
      expect(html).toContain(`aria-label="Share on ${name} (new tab)"`);
    }
    expect(html).toContain('aria-label="Share by email"');
    expect(html).toContain('aria-label="Copy link"');
    expect(html).not.toMatch(/<script|<iframe|<img/);
  });

  it("marks the Nepali part, and links to it only when it is there", () => {
    expect(renderToStaticMarkup(<ReadingView {...item} />)).not.toContain("nepali");
    const html = renderToStaticMarkup(
      <ReadingView {...item} titleNe="परीक्षण" bodyNe={text("पाठ")} />,
    );
    expect(html).toContain('href="#nepali"');
    expect(html).toMatch(/id="nepali" lang="ne"/);
  });

  it("writes titles safely into the addresses", () => {
    const to = shareTargets("https://example.com/insights/x", 'A & B? "नेपाल"');
    expect(new URL(to.x).searchParams.get("text")).toBe('A & B? "नेपाल"');
    expect(new URL(to.x).searchParams.get("url")).toBe("https://example.com/insights/x");
    expect(new URL(to.linkedIn).searchParams.get("url")).toBe("https://example.com/insights/x");
    expect(new URL(to.facebook).searchParams.get("u")).toBe("https://example.com/insights/x");
    expect(new URL(to.email).searchParams.get("subject")).toBe('A & B? "नेपाल"');
  });
});
