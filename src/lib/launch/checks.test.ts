import { describe, expect, it } from "vitest";
import { checkEnvironment, checkSite, type Seen } from "./checks";

const link = (label: string, href: string) => ({ kind: "link", label, href });
const section = (type: string, content: object = {}, hidden = false) => ({ id: "one", type, hidden, content });
const ready = (): Seen => ({
  pages: [
    { slug: "home", title: "Home", sections: [section("text"), section("contact")] },
    { slug: "disclaimer", title: "Disclaimer", sections: [section("text", { heading: "Words" })] },
    { slug: "privacy", title: "Privacy", sections: [section("text", { heading: "Words" })] },
  ],
  research: [{ path: "/insights/one", title: "One" }, { path: "/documents/two", title: "Two" }],
  settings: {
    company: { name: "a", address: "b", email: "c", phone: "d" },
    social: { facebook: "https://example.com", linkedin: "https://example.com", instagram: "https://example.com" },
    menu: { items: [link("About", "/#about"), link("Insights", "/insights"), link("Contact", "/#contact")] },
  },
});
const stops = (change: (seen: Seen) => void) => {
  const seen = ready();
  change(seen);
  return checkSite(seen).filter(({ level }) => level === "stop").map(({ text }) => text);
};

describe("the launch check", () => {
  it("finds nothing on a site that is ready", () => {
    expect(checkSite(ready())).toEqual([]);
  });

  it("finds a leftover text, however deep, but not in a hidden section or in ordinary words", () => {
    const deep = section("text", { body: { content: [{ content: [{ text: "PLACEHOLDER: words" }] }] } });
    expect(stops(({ pages }) => (pages[0]!.sections = [deep, section("contact")]))).toHaveLength(1);
    expect(stops(({ pages }) => (pages[0]!.sections = [section("text", { heading: "PLACEHOLDER" }, true), section("text"), section("contact")]))).toEqual([]);
    expect(stops(({ research }) => (research[0]!.title = "TEST article"))).toHaveLength(1);
    // The texts of the demo of 1 January 2027.
    expect(stops(({ research }) => (research[0]!.title = "SAMPLE: A note"))).toHaveLength(1);
    expect(stops(({ research }) => (research[0]!.title = "A sample of companies, and Samples"))).toEqual([]);
    expect(stops(({ research }) => (research[0]!.title = "A stress test, CONTEST and latest"))).toEqual([]);
  });

  it("finds links of the menu that go nowhere", () => {
    const menu = (...items: object[]) => (seen: Seen) => void (seen.settings.menu = { items });
    expect(stops(menu(link("x", "/no-such")))).toHaveLength(1);
    expect(stops(menu(link("x", "/#no-such")))).toHaveLength(1);
    expect(stops(menu(link("x", "/privacy/"), link("y", "/insights/one"), link("z", "/")))).toEqual([]);
    expect(stops(menu())).toEqual(["The menu is empty."]);
  });

  it("finds legal pages that are not published, and empty company details", () => {
    expect(stops((seen) => (seen.pages = seen.pages.slice(0, 1)))).toHaveLength(2);
    expect(stops(({ settings }) => (settings.company = { name: "a" }))).toHaveLength(3);
  });

  it("names missing settings, and never a value", () => {
    const found = checkEnvironment({ SUPABASE_URL: "FAKE-value", SUPABASE_SECRET_KEY: " " });
    expect(found.filter(({ level }) => level === "stop")).toHaveLength(4);
    expect(JSON.stringify(found)).not.toContain("FAKE-value");
  });

  it("stops at a key for the PDF passwords that is not 32 bytes, without showing it", () => {
    const about = (value: string) => JSON.stringify(checkEnvironment({ PDF_PASSWORD_KEY: value }));
    expect(about("FAKE-value")).toContain("PDF_PASSWORD_KEY must be 32 random bytes");
    expect(about("FAKE-value")).not.toContain("FAKE-value");
    expect(about(Buffer.alloc(32).toString("base64"))).not.toContain("PDF_PASSWORD_KEY");
  });
});
