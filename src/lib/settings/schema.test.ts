import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { contactPlace } from "@/sections/contact/schema";
import { mapAddress, mapInPage, phoneLink } from "./details";
import { type SettingKey, settingSchemas } from "./schema";

const migration = readFileSync("supabase/migrations/20261229110200_site_settings.sql", "utf8");
const later = readFileSync("supabase/migrations/20261230100000_public_site.sql", "utf8");
const menu = JSON.parse(later.split("$menu$")[1] ?? "") as { items: { href: string }[] };
const first = JSON.parse(migration.split("$settings$")[1] ?? "") as Record<string, object>;
const social = /set value = '(\{[^']+\})'::jsonb\s+where key = 'social'/.exec(later)?.[1] ?? "";
const stored: Record<string, unknown> = {
  ...first,
  company: { ...first.company, mapLink: "" },
  social: JSON.parse(social),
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
    expect(menu.items.at(-1)?.href).toBe(`/#${contactPlace}`);
    expect(JSON.parse(later.split("$contact$")[1] ?? "")).toMatchObject({
      type: "contact",
      content: { heading: "Get in touch" },
    });
  });

  it("makes the map link from the address, unless there is an own link", () => {
    const company = settingSchemas.company.parse(stored.company);
    expect(mapAddress({ ...company, address: "TEST road 1 & 2" })).toBe(
      "https://www.google.com/maps/search/?api=1&query=TEST+road+1+%26+2",
    );
    const own = { ...company, mapLink: "https://maps.app.goo.gl/TEST", mapPlace: "TEST House" };
    expect(mapAddress(own)).toBe("https://maps.app.goo.gl/TEST");
    expect(mapInPage(own)).toContain("TEST+House");
    expect(mapInPage({ ...company, address: "TEST road 1" })).toContain("TEST+road+1");
    expect(phoneLink("+977 (01) 555-0100")).toBe("tel:+977015550100");
  });

  it("refuses unsafe links", () => {
    const items = [{ kind: "link", label: "x", href: "javascript:alert(1)" }];
    expect(settingSchemas.menu.safeParse({ items, login: "x" }).success).toBe(false);
    const social = { facebook: "javascript:alert(1)", instagram: "", linkedin: "" };
    expect(settingSchemas.social.safeParse(social).success).toBe(false);
    for (const mapLink of ["javascript:alert(1)", "https://example.com/maps", "<iframe></iframe>"]) {
      const company = { ...(stored.company as object), mapLink };
      expect(settingSchemas.company.safeParse(company).success, mapLink).toBe(false);
    }
  });
});
