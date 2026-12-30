import { describe, expect, it } from "vitest";
import { parseStaffIdentifier } from "@/lib/auth/identifier";
import { fieldErrors } from "@/lib/auth/new-password";
import { handoverForm, staffForm } from "./details";

function read(form: { name?: string; username?: string; email?: string }) {
  const result = staffForm.safeParse({ name: "Test Person", username: "test", email: "", ...form });
  return result.success ? result.data : fieldErrors(result.error);
}

describe("a staff account", () => {
  it("tidies what was typed, and needs no email", () => {
    expect(read({ name: " Test  Person ", username: " Test.Person-1 " })).toEqual({
      full_name: "Test Person",
      username: "test.person-1",
      email: null,
    });
    expect(read({ email: "A@Example.com" })).toMatchObject({ email: "a@example.com" });
  });

  it.each([
    [{ username: "ab" }, "username"],
    [{ username: "" }, "username"],
    [{ username: "9800000000" }, "username"],
    [{ username: "a@example.com" }, "username"],
    [{ username: "x".repeat(31) }, "username"],
    [{ email: "no" }, "email"],
    [{ name: " " }, "name"],
  ])("refuses %j", (form, field) => {
    expect(Object.keys(read(form))).toEqual([field]);
  });

  it("signs in with a username or an email, never with a phone number", () => {
    expect(parseStaffIdentifier(" Test.Person ")).toEqual({ kind: "username", value: "test.person" });
    expect(parseStaffIdentifier("A@Example.com")).toEqual({ kind: "email", value: "a@example.com" });
    expect(parseStaffIdentifier("+977 9800000000")).toBeNull();
  });
});

describe("a handover", () => {
  const ids = {
    oldOwner: "5f0c1c5e-3b0e-4f0a-9c55-0d6a4b1f0001",
    newOwner: "5f0c1c5e-3b0e-4f0a-9c55-0d6a4b1f0002",
  };
  it("asks for a username only if the field is there", () => {
    expect(handoverForm.parse(ids).username).toBeNull();
    expect(handoverForm.parse({ ...ids, username: "" }).username).toBeNull();
    expect(handoverForm.parse({ ...ids, username: "Old-Owner" }).username).toBe("old-owner");
    expect(handoverForm.safeParse({ ...ids, username: "1" }).success).toBe(false);
    expect(handoverForm.safeParse({ ...ids, newOwner: "" }).success).toBe(false);
  });
});
