import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { type SettingKey, settingSchemas } from "./schema";

const migration = readFileSync("supabase/migrations/20261229110200_site_settings.sql", "utf8");
const menuMigration = readFileSync("supabase/migrations/20261229120000_menu.sql", "utf8");
const menu = JSON.parse(menuMigration.split("$menu$")[1] ?? "") as { items: { href: string }[] };
const stored: Record<string, unknown> = {
  ...(JSON.parse(migration.split("$settings$")[1] ?? "") as Record<string, unknown>),
  menu,
};

describe("site settings", () => {
  it("has a schema for each stored group, and the stored values pass", () => {
    expect(Object.keys(stored).sort()).toEqual(Object.keys(settingSchemas).sort());
    for (const key of Object.keys(settingSchemas) as SettingKey[]) {
      expect(settingSchemas[key].safeParse(stored[key]).error, key).toBeUndefined();
    }
  });

  it("has a Contact link that leads to a section of the home page", () => {
    const home = readFileSync("supabase/migrations/20261229110300_home_page.sql", "utf8");
    const id = menu.items[0]?.href.replace("/#heading-", "") ?? "";
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    const section = home.slice(home.indexOf(`"id": "${id}"`)).slice(0, 400);
    expect(section).toContain('"heading": "Get in touch"');
  });

  it("refuses unsafe links", () => {
    const items = [{ kind: "link", label: "x", href: "javascript:alert(1)" }];
    expect(settingSchemas.menu.safeParse({ items, login: "x" }).success).toBe(false);
    const social = { facebook: "javascript:alert(1)", instagram: "", linkedin: "" };
    expect(settingSchemas.social.safeParse(social).success).toBe(false);
  });
});
