import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { SiteHeader } from "./site-header";

vi.mock("next/navigation", () => ({ usePathname: () => "/about" }));

const links = [
  { label: "TEST about", href: "/about" },
  { label: "TEST place", href: "/#about" },
  { label: "TEST web", href: "https://example.com/about" },
];

describe("SiteHeader", () => {
  it("marks only the page that is open, and ends with the login", () => {
    const html = renderToStaticMarkup(<SiteHeader menu={{ links, login: "TEST login" }} />);
    // Once in the row for wide screens and once behind the button for narrow ones.
    const menus = html.split("<nav").slice(1);
    expect(menus).toHaveLength(2);
    for (const menu of menus) {
      const found = [...menu.matchAll(/<a [^>]*>[^<]*/g)].map(([text]) => text);
      expect(found.map((text) => text.split(">")[1])).toEqual([
        "TEST about",
        "TEST place",
        "TEST web",
        "TEST login",
      ]);
      expect(found.map((text) => text.includes('aria-current="page"'))).toEqual([
        true, false, false, false,
      ]);
      expect(found[3]).toContain('href="/login"');
    }
  });

  it("without a menu shows the login, and no button that opens nothing", () => {
    const html = renderToStaticMarkup(<SiteHeader />);
    expect(html).toContain("Investor Login");
    expect(html).not.toContain("<summary");
  });
});
