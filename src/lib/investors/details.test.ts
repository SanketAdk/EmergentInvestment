import { expect, it } from "vitest";
import { fieldErrors } from "@/lib/auth/new-password";
import { investorForm } from "./details";

function read(form: { name?: string; email?: string; phone?: string }) {
  const result = investorForm.safeParse({ name: "Test Person", email: "", phone: "", ...form });
  return result.success ? result.data : fieldErrors(result.error);
}

it("tidies the name, email and number", () => {
  expect(read({ name: "  Test   Person ", email: "A@Example.com", phone: "980 000 0000" })).toEqual({
    full_name: "Test Person",
    email: "a@example.com",
    phone: "+9779800000000",
  });
});

it("needs only one way to sign in", () => {
  expect(read({ email: "a@example.com" })).toMatchObject({ phone: null });
  expect(read({ phone: "9800000000" })).toMatchObject({ email: null });
});

it.each([
  [{}, "email"],
  [{ email: "not an email" }, "email"],
  [{ email: "a@example.com", phone: "12" }, "phone"],
  [{ name: "  ", email: "a@example.com" }, "name"],
])("refuses %j", (form, field) => {
  expect(Object.keys(read(form))).toContain(field);
});
