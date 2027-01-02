import { expect, it } from "vitest";
import { tidyCopyNumber } from "./copy-number";

it.each([
  ["ABCD-2345", "ABCD-2345"],
  [" abcd2345 ", "ABCD-2345"],
  ["No. abcd 2345", "ABCD-2345"],
  ["NO ABCD–2345", "ABCD-2345"],
  ["ABCD-234", null],
  ["ABCD-23456", null],
  ["ABCO-2345", null],
  ["%' OR 1=1", null],
  ["", null],
])("reads %j as %j", (typed, number) => expect(tidyCopyNumber(typed)).toBe(number));
