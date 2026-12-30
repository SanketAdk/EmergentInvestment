import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Memo } from "@/lib/research/live";
import { MemosBelow, MemosBeside } from "./memos";

const memo = (number: number, date: string, title = `TEST memo ${number}`): Memo => ({
  id: String(number),
  title,
  date,
  href: `/insights/test-${number}`,
});
const draw = (items: Memo[], current?: string) =>
  renderToStaticMarkup(<MemosBeside items={items} current={current} />);
/** Each year, and whether it starts open. */
const years = (html: string) =>
  [...html.matchAll(/<details( open="")?[^>]*><summary[^>]*>.*?<\/svg>(\d{4})/g)].map(([, open, year]) => [
    year, open !== undefined,
  ]);

describe("memos by year", () => {
  it("shows nothing when there are none", () => {
    expect(draw([])).toBe("");
    expect(renderToStaticMarkup(<MemosBelow items={[]} />)).toBe("");
  });

  it("has a row for each year, newest first, with the newest open", () => {
    const html = draw([memo(1, "2024-05-01"), memo(2, "2026-01-01"), memo(3, "2025-12-31")]);
    expect(years(html)).toEqual([["2026", true], ["2025", false], ["2024", false]]);
    expect(html).toContain("1 January 2026");
  });

  it("opens the year of the open article instead, and marks only that article", () => {
    const html = draw([memo(1, "2024-05-01"), memo(2, "2026-01-01")], "/insights/test-1");
    expect(years(html)).toEqual([["2026", false], ["2024", true]]);
    expect(html.match(/aria-current="page"/g)).toHaveLength(1);
    expect(html).toMatch(/<a [^>]*aria-current="page"[^>]*href="\/insights\/test-1"|<a [^>]*href="\/insights\/test-1"[^>]*aria-current="page"/);
  });

  it("holds 200 in one year, twenty years, a very long title and a Nepali one", () => {
    const many = Array.from({ length: 200 }, (_, number) => memo(number, "2026-03-01"));
    expect(draw(many).match(/<a /g)).toHaveLength(200);
    expect(draw(many)).toContain("200<span");
    const old = Array.from({ length: 20 }, (_, number) => memo(number, `${2007 + number}-01-01`));
    expect(years(draw(old))).toHaveLength(20);
    const html = draw([memo(1, "2026-01-01", "x".repeat(200)), memo(2, "2026-01-02", "परीक्षण शीर्षक")]);
    expect(html).toContain("परीक्षण शीर्षक");
    expect(html).toContain("wrap-anywhere");
  });

  it("is one closed row on a narrow screen", () => {
    const html = renderToStaticMarkup(<MemosBelow items={[memo(1, "2026-01-01")]} />);
    expect(html).toMatch(/^<nav[^>]*><details class/);
    expect(html).toContain("Memos by year");
  });
});
