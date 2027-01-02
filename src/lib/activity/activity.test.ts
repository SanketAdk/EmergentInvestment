import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { actionLabels } from "./labels";
import { activityFilter, startOfDay, whenText } from "./list";

describe("the activity log", () => {
  it("has words for every action that is ever written, also by the old scripts", () => {
    const text = readFileSync("supabase/migrations/20261230210000_activity_record.sql", "utf8");
    const groups = Object.keys(actionLabels).map((action) => action.split(".")[0]);
    const written = [...text.matchAll(/'([a-z]+)\.([a-z-]+)'/g)]
      .filter(([, group]) => groups.includes(group))
      .map(([, group, name]) => `${group}.${name}`);
    // Put together from two parts in the migration.
    for (const [, name] of text.matchAll(/'\.([a-z-]+)'/g)) {
      const areas = ["published", "draft-saved"].includes(name ?? "") ? ["page", "research"] : ["investor", "staff"];
      for (const area of areas) written.push(`${area}.${name}`);
    }
    for (const name of ["password-changed", "authenticator-added", "authenticator-removed", "change-unfinished"]) {
      expect(text).toContain(`'${name}'`);
      written.push(`own.${name}`);
    }
    const copies = readFileSync("supabase/migrations/20270102100000_pdf_copies.sql", "utf8");
    for (const [, name] of copies.matchAll(/private\.record\('research\.([a-z-]*[a-z])'/g)) written.push(`research.${name}`);
    for (const purpose of ["shown", "copied"]) {
      expect(copies).toContain("'research.pdf-password-' || purpose");
      written.push(`research.pdf-password-${purpose}`);
    }
    const recovery = readFileSync("supabase/migrations/20270102110000_forgotten_passwords.sql", "utf8");
    for (const name of ["own.password-reset", "own.email-confirmed", "staff.email-confirmed"]) {
      expect(recovery).toContain(`'${name}'`);
      written.push(name);
    }
    const before = ["created", "password-changed", "authenticator-added", "authenticator-removed", "authenticator-reset"];
    for (const name of before) written.push(`owner.${name}`);
    expect([...new Set(written)].sort()).toEqual(Object.keys(actionLabels).sort());
  });

  it("shows the first and the last time of several saves in one entry", () => {
    const [first, last] = ["2020-01-01T08:17:00Z", "2020-01-01T08:45:00Z"];
    expect(whenText(first, last, 1)).toBe("1 January 2020 at 14:02");
    expect(whenText(first, last, 12)).toBe("1 January 2020 at 14:02 to 14:30, 12 times");
  });

  it("starts a day at midnight in Kathmandu", () => {
    expect(startOfDay("2020-03-01")).toBe("2020-02-29T18:15:00.000Z");
    expect(startOfDay("2020-02-29", 1)).toBe("2020-02-29T18:15:00.000Z");
  });

  it("treats a filter that makes no sense as no filter", () => {
    const raw = { about: "__proto__", from: "2020-02-31", to: ["x"], page: "-1" };
    expect(activityFilter.parse(raw)).toEqual({ about: "", from: "", to: "", page: 1 });
    expect(activityFilter.parse({ about: "pages", from: "2020-02-01" })).toEqual({
      about: "pages",
      from: "2020-02-01",
      to: "",
      page: 1,
    });
  });
});
