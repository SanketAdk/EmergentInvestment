import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { type SettingKey, settingSchemas } from "./schema";

const migration = readFileSync("supabase/migrations/20261229110200_site_settings.sql", "utf8");
const stored = JSON.parse(migration.split("$settings$")[1] ?? "") as Record<string, unknown>;

describe("site settings", () => {
  it("has a schema for each stored group, and the stored values pass", () => {
    expect(Object.keys(stored).sort()).toEqual(Object.keys(settingSchemas).sort());
    for (const key of Object.keys(settingSchemas) as SettingKey[]) {
      expect(settingSchemas[key].safeParse(stored[key]).error, key).toBeUndefined();
    }
  });

  it("refuses unsafe links", () => {
    const items = [{ label: "x", href: "javascript:alert(1)" }];
    expect(settingSchemas.menu.safeParse({ items }).success).toBe(false);
    const social = { facebook: "javascript:alert(1)", instagram: "", linkedin: "" };
    expect(settingSchemas.social.safeParse(social).success).toBe(false);
  });
});
