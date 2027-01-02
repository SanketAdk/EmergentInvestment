import { randomBytes, randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { newPdfPassword, openPassword, sealPassword } from "./password";

const key = () => randomBytes(32).toString("base64");
const item = randomUUID();
beforeEach(() => void vi.stubEnv("PDF_PASSWORD_KEY", key()));

describe("the password of a PDF", () => {
  it("is long, and has nothing that looks alike", () => {
    const made = Array.from({ length: 500 }, newPdfPassword);
    for (const password of made) expect(password).toMatch(/^[a-hj-km-np-z2-9]{4}(-[a-hj-km-np-z2-9]{4}){3}$/);
    expect(new Set(made).size).toBe(made.length);
  });

  it("is the same again after it was stored, and looks different each time", () => {
    const password = newPdfPassword();
    const [one, two] = [sealPassword(password, item), sealPassword(password, item)];
    expect(one).not.toBe(two);
    expect(one).not.toContain(password.slice(0, 4));
    expect([openPassword(one, item), openPassword(two, item)]).toEqual([password, password]);
  });

  it("has exactly the form that the database accepts", () => {
    // The same as in the migration for pdf_passwords.
    const form = /^v1\.[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]{26}\.[A-Za-z0-9_-]{22}$/;
    for (let count = 0; count < 100; count++) expect(sealPassword(newPdfPassword(), item)).toMatch(form);
  });

  it("cannot be read for another item, with another key, or when a part was changed", () => {
    const sealed = sealPassword(newPdfPassword(), item);
    expect(() => openPassword(sealed, randomUUID())).toThrow();
    const parts = sealed.split(".");
    for (const at of [1, 2, 3]) {
      const other = [...parts];
      other[at] = sealPassword(newPdfPassword(), item).split(".")[at] ?? "";
      expect(() => openPassword(other.join("."), item), String(at)).toThrow();
    }
    expect(() => openPassword([...parts.slice(0, 3), (parts[3] ?? "").slice(0, 6)].join("."), item)).toThrow();
    expect(() => openPassword("", item)).toThrow();
    vi.stubEnv("PDF_PASSWORD_KEY", key());
    expect(() => openPassword(sealed, item)).toThrow();
  });

  it.each(["", "WRONG-VALUE", randomBytes(16).toString("base64"), randomBytes(32).toString("hex")])(
    "needs a real key, and never prints a wrong one",
    (wrong) => {
      vi.stubEnv("PDF_PASSWORD_KEY", wrong);
      let message = "";
      try {
        sealPassword("kmtw-7394-hpxr-2856", item);
      } catch (error) {
        message = String(error);
      }
      expect(message).toContain("PDF_PASSWORD_KEY");
      expect(message).not.toContain("kmtw");
      if (wrong) expect(message).not.toContain(wrong);
    },
  );
});
