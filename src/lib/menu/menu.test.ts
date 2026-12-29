import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { builtInDetails } from "@/lib/settings/live";
import { menuMark, readMenu } from "./live";
import { inOrder, readStoredMenu, resolveMenu, slugInLink } from "./resolve";
import { checkMenu, isMenuLink, type StoredItem } from "./schema";

const link = (label: string, href = "https://example.com") => ({ kind: "link" as const, label, href });
const place = (id: string) => ({ kind: "page" as const, id });
const page = (slug: string, menu_label: string | null = null) => ({
  id: randomUUID(),
  slug,
  title: `TEST ${slug}`,
  menu_label,
});

describe("web links in the menu", () => {
  it.each([
    "https://example.com/a?b=c#d",
    "HTTPS://example.com",
    "mailto:name@example.com",
    "/",
    "/about",
    "/#heading-1",
    // Built-in addresses, for stage 6.
    "/research",
    "/documents",
    "/login",
  ])("allows %j", (address) => {
    expect(isMenuLink(address)).toBe(true);
  });

  it.each([
    "",
    "about",
    "example.com",
    "http://example.com",
    "https:example.com",
    "https:/example.com",
    "tel:+9770000000000",
    "mailto:",
    "mailto:name",
    "javascript:alert(1)",
    " javascript:alert(1)",
    "java\nscript:alert(1)",
    "data:text/html,x",
    "ftp://example.com",
    "//evil.example.com",
    "///evil.example.com",
    "/\\evil.example.com",
    "/\t/evil.example.com",
    "/admin",
    "/investors/1",
  ])("refuses %j", (address) => {
    expect(isMenuLink(address)).toBe(false);
  });

  it("finds the page that a link opens", () => {
    expect(slugInLink("/About/?x=1#team")).toBe("about");
    expect(slugInLink("/%61bout")).toBe("about");
    expect(slugInLink("/x/../about")).toBe("about");
    expect(slugInLink("/#top")).toBeNull();
    expect(slugInLink("https://example.com/about")).toBeNull();
  });
});

describe("checkMenu", () => {
  const id = randomUUID();

  it("tidies what the owner typed", () => {
    const items = [{ ...place(id), label: " " }, link(" TEST ", " /research ")];
    expect(checkMenu({ items, login: " Log in ", removed: [] })).toEqual({
      menu: { items: [{ ...place(id), label: "" }, link("TEST", "/research")], login: "Log in", removed: [] },
    });
  });

  it("names each wrong field by its place", () => {
    const items = [{ ...place(id), label: "x".repeat(41) }, link("", "javascript:alert(1)")];
    const checked = checkMenu({ items, login: " ", removed: [] });
    const problems = "problems" in checked ? checked.problems : {};
    expect(Object.keys(problems).sort()).toEqual(["0.label", "1.href", "1.label", "login"]);
  });

  it("refuses what is no menu", () => {
    for (const raw of [undefined, null, [], {}, { items: [{ kind: "x" }], login: "x", removed: [] }]) {
      expect("problems" in checkMenu(raw), JSON.stringify(raw)).toBe(true);
    }
  });
});

describe("the menu that visitors see", () => {
  const [a, b, c] = [page("a"), page("b", "TEST label"), page("c")];

  it("keeps the owner's order, puts new pages last and leaves out what is gone", () => {
    const items = [place(b.id), link("TEST web"), place(randomUUID()), place(b.id), place(a.id)];
    expect(resolveMenu({ items, login: "TEST login" }, [a, b, c])).toEqual({
      links: [
        { label: "TEST label", href: "/b" },
        { label: "TEST web", href: "https://example.com" },
        { label: "TEST a", href: "/a" },
        { label: "TEST c", href: "/c" },
      ],
      login: "TEST login",
    });
    expect(inOrder(items, [])).toEqual([link("TEST web")]);
  });

  it("leaves out a damaged link and always has a login", () => {
    const good: StoredItem = link("TEST");
    const items = [good, link("TEST", "javascript:alert(1)"), null, { kind: "page", id: "1" }];
    expect(readStoredMenu({ items, login: "" })).toEqual({
      items: [good],
      login: "Investor Login",
      damaged: 3,
    });
    for (const value of [undefined, null, [], { items: 5 }]) {
      expect(readStoredMenu(value)).toEqual({ items: [], login: "Investor Login", damaged: 0 });
    }
  });

  it("has another mark after any change", () => {
    const menu = resolveMenu({ items: [link("TEST")], login: "x" }, [a]);
    const marks = [
      menu,
      { ...menu, login: "y" },
      { ...menu, links: menu.links.toReversed() },
      { ...menu, links: menu.links.slice(1) },
    ].map((menu) => menuMark(menu, builtInDetails));
    expect(new Set(marks).size).toBe(4);
    expect(menuMark(structuredClone(menu), builtInDetails)).toBe(marks[0]);
  });
});

describe("readMenu", () => {
  const database = vi.fn<typeof fetch>();
  const answer = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  const isPages = (input: unknown) => String(input).includes("/pages?");

  beforeEach(() => {
    vi.stubEnv("SUPABASE_URL", "http://127.0.0.1:1");
    vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_FAKE");
    vi.stubGlobal("fetch", database);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    database.mockReset();
  });

  it("asks as a visitor, for ticked pages only", async () => {
    const shown = page("shown");
    const value = { items: [], login: "TEST login" };
    database.mockImplementation(async (input) => answer(isPages(input) ? [shown] : [{ value }]));
    expect(await readMenu()).toEqual({
      links: [{ label: "TEST shown", href: "/shown" }],
      login: "TEST login",
    });
    const call = database.mock.calls.find(([input]) => isPages(input));
    expect(String(call?.[0])).toContain("in_menu=eq.true");
    expect(new Headers(call?.[1]?.headers).get("apikey")).toBe("sb_publishable_FAKE");
  });

  it("throws when either part cannot be read, so that no page is stored without its menu", async () => {
    for (const broken of [true, false]) {
      database.mockImplementation(async (input) =>
        isPages(input) === broken ? answer({ message: "x" }, 503) : answer([]),
      );
      await expect(readMenu()).rejects.toThrow("could not be read");
    }
  });
});
