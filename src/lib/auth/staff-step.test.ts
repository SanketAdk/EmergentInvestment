import { expect, it } from "vitest";
import { staffStep } from "./staff-step";

it.each([
  // passed a code, temporary password, authenticators, next step
  [false, true, 0, "password"],
  [false, false, 0, "setup"],
  [false, true, 1, "code"],
  [false, false, 1, "code"],
  [false, false, 2, "code"],
  [true, true, 1, "password"],
  [true, false, 1, "ready"],
] as const)("code %s, temporary %s, %i registered: %s", (passedCode, mustChangePassword, authenticators, step) => {
  expect(staffStep({ passedCode, mustChangePassword, authenticators })).toBe(step);
});
