import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { privatePaths } from "@/lib/security-headers";
import { addressProblem, pathOf, reservedAddresses, slugFromPath, suggestAddress, tidyAddress } from "./address";

describe("page addresses", () => {
  it("finds the home page only at /", () => {
    expect(slugFromPath(undefined)).toBe("home");
    expect(slugFromPath([])).toBe("home");
    expect(slugFromPath(["home"])).toBeNull();
  });

  it("accepts plain names and refuses the rest without asking the database", () => {
    expect(slugFromPath(["about-us"])).toBe("about-us");
    for (const path of [["a", "b"], ["About"], ["a b"], ["a%20b"], ["-a"], ["a".repeat(81)], ["admin"]]) {
      expect(slugFromPath(path), path.join("/")).toBeNull();
    }
  });

  it("tidies what the owner types and says what is wrong", () => {
    expect(tidyAddress(" /About-Us/ ")).toBe("about-us");
    expect(addressProblem("about-us")).toBeNull();
    for (const wrong of ["", "two words", "a/b", "é", "a--b", "a".repeat(81), "home", "admin"]) {
      expect(addressProblem(wrong), wrong).not.toBeNull();
    }
    expect(pathOf("home")).toBe("/");
    expect(pathOf("about-us")).toBe("/about-us");
  });

  it("suggests an address that can be used, or none", () => {
    expect(suggestAddress("Our Café & Team")).toBe("our-cafe-team");
    expect(suggestAddress("  What’s new, 2026? ")).toBe("whats-new-2026");
    expect(suggestAddress("नेपाली")).toBe("");
    for (const title of ["a".repeat(200), `${"a".repeat(79)} b`, "-- x --"]) {
      expect(addressProblem(suggestAddress(title)), title).toBeNull();
    }
  });

  it("reserves the same addresses as the database, and all that the site uses", () => {
    const migration = readFileSync("supabase/migrations/20261229130000_research_files.sql", "utf8");
    const list = /slug not in \(([^)]*)\)/.exec(migration)?.[1] ?? "";
    expect([...list.matchAll(/'([^']+)'/g)].map((match) => match[1])).toEqual([
      ...reservedAddresses,
    ]);
    for (const path of privatePaths) expect(reservedAddresses).toContain(path);
    const folders = readdirSync("src/app", { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && !entry.name.startsWith("("))
      .map(({ name }) => name);
    for (const folder of folders) expect(reservedAddresses).toContain(folder);
  });
});
