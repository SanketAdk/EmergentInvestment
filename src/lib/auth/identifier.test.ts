import { describe, expect, it } from "vitest";
import { normalizeEmail, normalizePhone, parseIdentifier } from "./identifier";

describe("phone numbers", () => {
  it.each([
    "+9779800000000",
    "9779800000000",
    "009779800000000",
    "9800000000",
    "09800000000",
    "980-0000000",
    "980 000 0000",
    " (980) 000.0000 ",
    "+977 980-000-0000",
    "+977 0980 000 0000",
    "९८०००००००0",
    "+९७७ ९८०००००००0",
  ])("reads %j as the same Nepali mobile", (typed) => {
    expect(normalizePhone(typed)).toBe("+9779800000000");
  });

  it("does not mistake a Nepali mobile that starts with 977 for a country code", () => {
    expect(normalizePhone("9770000000")).toBe("+9779770000000");
  });

  it("reads a landline with its area code", () => {
    expect(normalizePhone("01-4000000")).toBe("+97714000000");
  });

  it("keeps another country's code", () => {
    expect(normalizePhone("+1 202 555 0100")).toBe("+12025550100");
    expect(normalizePhone("0044 20 7946 0000")).toBe("+442079460000");
  });

  it.each(["", "  ", "+", "123", "98000abc00", "+977 98 ext 5", "++9779800000000", "1".repeat(20)])(
    "refuses %j",
    (typed) => {
      expect(normalizePhone(typed)).toBeNull();
    },
  );
});

describe("emails", () => {
  it("trims and lowers the case", () => {
    expect(normalizeEmail("  Test.Person@Example.COM ")).toBe("test.person@example.com");
  });

  it.each(["", "@", "a@", "@example.com", "a b@example.com", "a@example", "a@@example.com"])(
    "refuses %j",
    (typed) => {
      expect(normalizeEmail(typed)).toBeNull();
    },
  );
});

it("an @ decides which one it is", () => {
  expect(parseIdentifier("A@example.com")).toEqual({ kind: "email", value: "a@example.com" });
  expect(parseIdentifier("9800000000")).toEqual({ kind: "phone", value: "+9779800000000" });
  expect(parseIdentifier("9800000000@")).toBeNull();
});
