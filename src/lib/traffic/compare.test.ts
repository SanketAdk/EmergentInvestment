import { expect, it } from "vitest";
import { compareText, monthText } from "./compare";

it("compares two months in words, without dividing by nothing", () => {
  expect(compareText(140, 100)).toBe("40 more than in the same days of last month (+40%)");
  expect(compareText(50, 100)).toBe("50 fewer than in the same days of last month (−50%)");
  expect(compareText(1200, 0)).toBe("1,200 more than in the same days of last month");
  expect(compareText(0, 0)).toBe("The same as in the same days of last month");
});

it("names a month", () => expect(monthText("2020-01")).toBe("January 2020"));
