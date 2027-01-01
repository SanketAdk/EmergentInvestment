import { expect, test } from "vitest";
import { asOpened, isOld, openedField } from "./as-opened";

const now = { id: "1", name: "TEST Person", email: "a@example.com", phone: null };
const form = (opened?: string) => {
  const data = new FormData();
  if (opened !== undefined) data.set(openedField, opened);
  return data;
};

test("a screen is old once any detail has changed, or when it does not say what it showed", () => {
  expect(isOld(form(asOpened(now)), now)).toBe(false);
  expect(isOld(form(asOpened(now)), { ...now, phone: undefined as unknown as null })).toBe(false);
  for (const change of [{ name: "TEST Other" }, { email: null }, { email: "b@example.com" }, { phone: "+9770001" }, { username: "x" }]) {
    expect(isOld(form(asOpened(now)), { ...now, ...change }), JSON.stringify(change)).toBe(true);
  }
  expect(isOld(form(), now)).toBe(true);
  // One detail is never read as another.
  expect(asOpened({ name: "a", email: "b", phone: null })).not.toBe(asOpened({ name: "a", email: null, phone: "b" }));
});
