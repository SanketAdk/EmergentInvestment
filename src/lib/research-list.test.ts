import { describe, expect, it } from "vitest";
import {
  formatFullDate,
  groupByYear,
  type ResearchItem,
} from "./research-list";

const item = (id: string, date: string): ResearchItem => ({
  id,
  date,
  title: `Fake ${id}`,
  summary: "Fake",
});

describe("formatFullDate", () => {
  it("writes the date in full", () => {
    expect(formatFullDate("2001-03-09")).toBe("9 March 2001");
  });

  it("does not shift at the ends of the year", () => {
    expect(formatFullDate("2001-01-01")).toBe("1 January 2001");
    expect(formatFullDate("2001-12-31")).toBe("31 December 2001");
  });
});

describe("groupByYear", () => {
  it("puts the newest year and the newest item first", () => {
    const groups = groupByYear([
      item("a", "2000-05-01"),
      item("b", "2001-02-01"),
      item("c", "2001-10-01"),
    ]);
    expect(groups.map((g) => [g.year, g.items.map((i) => i.id)])).toEqual([
      ["2001", ["c", "b"]],
      ["2000", ["a"]],
    ]);
  });

  it("leaves the given list alone and accepts an empty one", () => {
    const items = [item("a", "2000-01-01"), item("b", "2001-01-01")];
    groupByYear(items);
    expect(items.map((i) => i.id)).toEqual(["a", "b"]);
    expect(groupByYear([])).toEqual([]);
  });
});
