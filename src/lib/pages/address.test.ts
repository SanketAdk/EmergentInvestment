import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { privatePaths } from "@/lib/security-headers";
import { reservedAddresses, slugFromPath } from "./address";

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

  it("reserves the same addresses as the database, and all that the site uses", () => {
    const migration = readFileSync("supabase/migrations/20261229110000_pages.sql", "utf8");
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
