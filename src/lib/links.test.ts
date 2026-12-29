import { describe, expect, it } from "vitest";
import { isSafeLink } from "./links";

describe("isSafeLink", () => {
  it.each([
    "https://example.com/a?b=c#d",
    "http://example.com",
    "mailto:name@example.com",
    "tel:+9770000000000",
    "/",
    "/about",
    "/#contact",
    "/login",
    "/investors-guide",
  ])("allows %j", (address) => {
    expect(isSafeLink(address)).toBe(true);
  });

  it.each([
    "",
    "about",
    "example.com",
    "javascript:alert(1)",
    "JaVaScRiPt:alert(1)",
    " javascript:alert(1)",
    "java\nscript:alert(1)",
    "java\tscript:alert(1)",
    "\u0001javascript:alert(1)",
    "javascript\u200b:alert(1)",
    "vbscript:x",
    "data:text/html,<script>alert(1)</script>",
    "file:///etc/passwd",
    "blob:https://example.com/x",
    "//evil.example.com",
    "/\\evil.example.com",
    "/\t/evil.example.com",
    "/admin",
    "/ADMIN/pages",
    "/investors",
    "/about/../investors/1",
    "/%61dmin",
    "/%",
  ])("refuses %j", (address) => {
    expect(isSafeLink(address)).toBe(false);
  });
});
