import { expect, it } from "vitest";
import { safeReason } from "./safe-reason";
import { visitorAddress } from "./visitor-address";

const from = (value?: string) =>
  visitorAddress(new Headers(value === undefined ? {} : { "x-forwarded-for": value }));

it("takes the address nearest to us", () => {
  expect(from("192.0.2.1")).toBe("192.0.2.1");
  expect(from("203.0.113.9, 192.0.2.1")).toBe("192.0.2.1");
  expect(from("::ffff:192.0.2.1")).toBe("192.0.2.1");
  expect(from("2001:db8::1")).toBe("2001:db8::1");
});

it("refuses anything that is not an address", () => {
  expect(from()).toBeNull();
  expect(from("")).toBeNull();
  expect(from("not an address")).toBeNull();
});

it("keeps an error's message out of the log", () => {
  const error = Object.assign(new Error("a@example.com is taken"), { code: "23505" });
  expect(safeReason(error)).toBe("Error 23505");
  expect(safeReason({ code: "PGRST000", message: "a@example.com" })).toBe("PGRST000");
  expect(safeReason("a@example.com")).toBe("unknown error");
});
