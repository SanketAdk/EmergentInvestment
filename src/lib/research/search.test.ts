import { describe, expect, it } from "vitest";
import { categoriesOf, type SearchableItem, searchItems, searchShape } from "./search";

const item = (id: string, more: Partial<SearchableItem> = {}): SearchableItem => ({
  id,
  title: `TEST ${id}`,
  date: "2001-01-01",
  summary: "",
  category: "",
  tags: [],
  titleNe: "",
  summaryNe: "",
  ...more,
});
const items = [
  item("a", { title: "Banks in Nepal", category: "Banks" }),
  item("b", { summary: "Water and power", category: "Energy", tags: ["hydro"] }),
  item("c", { titleNe: "नेपालका बैंकहरू", category: "Banks" }),
];
const find = (q: string, category = "") => searchItems(items, { q, category }).map(({ id }) => id);

describe("the search in the portal", () => {
  it("finds every word, anywhere and in any order", () => {
    expect(find("")).toEqual(["a", "b", "c"]);
    expect(find("NEPAL banks")).toEqual(["a"]);
    expect(find("hydro power")).toEqual(["b"]);
    expect(find("energy")).toEqual(["b"]);
    expect(find("बैंक")).toEqual(["c"]);
    expect(find("nepal hydro")).toEqual([]);
    // Not a pattern.
    expect(find(".*")).toEqual([]);
    expect(find("%")).toEqual([]);
  });

  it("keeps to one category", () => {
    expect(find("", "Banks")).toEqual(["a", "c"]);
    expect(find("nepal", "Energy")).toEqual([]);
    expect(categoriesOf(items)).toEqual(["Banks", "Energy"]);
  });

  it("treats anything odd in the address as nothing typed", () => {
    expect(searchShape.parse({})).toEqual({ q: "", category: "" });
    expect(searchShape.parse({ q: ["a", "b"], category: " Banks " })).toEqual({ q: "", category: "Banks" });
    expect(searchShape.parse({ q: "x".repeat(500) }).q).toHaveLength(200);
  });
});
