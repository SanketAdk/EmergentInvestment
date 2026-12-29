import { expect, it } from "vitest";
import { temporaryPassword } from "./temporary-password";

const many = Array.from({ length: 2000 }, temporaryPassword);

it("is four groups of clear characters", () => {
  for (const password of many) {
    expect(password).toMatch(/^[bcdfghjkmnpqrstvwxyz2-9]{4}(-[bcdfghjkmnpqrstvwxyz2-9]{4}){3}$/);
  }
});

it("meets the Supabase rules: 12 characters, a letter and a digit", () => {
  for (const password of many) {
    expect(password.length).toBeGreaterThanOrEqual(12);
    expect(password).toMatch(/[a-z]/);
    expect(password).toMatch(/[0-9]/);
  }
});

it("does not repeat, and uses every character", () => {
  expect(new Set(many).size).toBe(many.length);
  expect(new Set(many.join("").replaceAll("-", "")).size).toBe(28);
});
