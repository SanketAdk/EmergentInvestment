import { expect, it } from "vitest";
import { fieldErrors, newPasswordForm } from "./new-password";

const good = { current: "old-password-1", next: "new-password-2", repeat: "new-password-2" };

function errors(change: Partial<typeof good>) {
  const result = newPasswordForm.safeParse({ ...good, ...change });
  return result.success ? {} : fieldErrors(result.error);
}

it("accepts a good new password", () => {
  expect(errors({})).toEqual({});
});

it.each([
  ["too short", { next: "short-1", repeat: "short-1" }, "next"],
  ["no digit", { next: "only-letters-here", repeat: "only-letters-here" }, "next"],
  ["no letter", { next: "123456789012", repeat: "123456789012" }, "next"],
  ["too long", { next: `${"a1".repeat(37)}`, repeat: `${"a1".repeat(37)}` }, "next"],
  ["not repeated", { repeat: "new-password-3" }, "repeat"],
  ["unchanged", { next: good.current, repeat: good.current }, "next"],
  ["no current password", { current: "" }, "current"],
])("refuses one that is %s", (_name, change, field) => {
  expect(Object.keys(errors(change))).toContain(field);
});
