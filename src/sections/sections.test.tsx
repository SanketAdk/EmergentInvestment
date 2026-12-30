import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { builtInDetails } from "@/lib/settings/live";
import { PageSections } from "./display";
import { definitions, readSections, type Section, type SectionType } from "./registry";

// The build of Next.js makes the font. There is none here.
vi.mock("next/font/google", () => ({ Source_Serif_4: () => ({ variable: "serif" }) }));

const mediaId = "00000000-0000-4000-8000-000000000001";
const images = { [mediaId]: { src: "/test.png", width: 40, height: 30 } };
const body = {
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text: "TEST body" }] }],
};

/** As version 1 of the large heading was saved. */
const firstHero = { heading: "TEST heading", intro: "TEST intro", buttonLabel: "Go", buttonLink: "/about" };
const full: Record<SectionType, unknown> = {
  hero: { ...firstHero, headingNe: "", introNe: "", buttonLabelNe: "", slides: [] },
  text: { heading: "TEST heading", body },
  "text-image": {
    heading: "TEST heading",
    body,
    image: { mediaId, alt: "TEST image", decorative: false },
  },
  principles: { heading: "TEST heading", items: [{ title: "TEST principle", text: "TEST text" }] },
  "featured-research": { heading: "TEST heading", intro: "", count: "3" },
  "featured-documents": { heading: "TEST heading", intro: "", count: "1" },
  "call-to-action": {
    heading: "TEST heading",
    intro: "TEST intro",
    buttonLabel: "Go",
    buttonLink: "/about",
  },
  contact: { heading: "TEST heading", intro: "TEST intro" },
};
const types = Object.keys(definitions) as SectionType[];

let count = 0;
function raw(type: string, content: unknown, change: Record<string, unknown> = {}) {
  count += 1;
  return {
    id: `00000000-0000-4000-8000-${String(count).padStart(12, "0")}`,
    type,
    version: 1,
    hidden: false,
    theme: "light",
    arrangement: Object.hasOwn(definitions, type)
      ? definitions[type as SectionType].arrangements[0]?.value
      : "left",
    content,
    ...change,
  };
}

const good = (list: unknown[]): Section[] =>
  readSections(list).flatMap((result) => ("section" in result ? [result.section] : []));
const reasons = (list: unknown) =>
  readSections(list).map((result) => ("problem" in result ? result.problem.reason : "ok"));
const draw = (list: unknown[], title = "TEST page") =>
  renderToStaticMarkup(
    <PageSections title={title} sections={good(list)} images={images} details={builtInDetails} />,
  );

describe.each(types)("%s", (type) => {
  const definition = definitions[type];

  it("draws every arrangement, in light and dark", () => {
    for (const { value } of definition.arrangements) {
      for (const theme of ["light", "dark"]) {
        const list = [raw(type, full[type], { arrangement: value, theme })];
        expect(reasons(list)).toEqual(["ok"]);
        const html = draw(list);
        expect(html).toContain("TEST heading");
        // The moving scene is black, whatever was chosen.
        expect(html).toContain(value === "scene" ? "theme-dark" : `theme-${theme}`);
        expect(html.match(/<h1/g)).toHaveLength(1);
      }
    }
  });

  it("can be read and drawn while it is still empty", () => {
    const list = [raw(type, definition.empty())];
    expect(reasons(list)).toEqual(["ok"]);
    expect(draw(list)).toContain("TEST page");
  });

  it("lists what is missing, and nothing when it is complete", () => {
    const missing = definition.missing as unknown as (content: unknown) => Record<string, string>;
    expect(Object.keys(missing(definition.empty())).length).toBeGreaterThan(0);
    expect(missing(full[type])).toEqual({});
  });

  it("is skipped when its content is wrong", () => {
    expect(reasons([raw(type, null)])).toEqual(["damaged"]);
    expect(reasons([raw(type, { heading: 1 })])).toEqual(["damaged"]);
    expect(reasons([raw(type, full[type], { arrangement: "sideways" })])).toEqual(["damaged"]);
    expect(reasons([raw(type, full[type], { version: 99 })])).toEqual(["newer"]);
  });

  it("shows pasted tags as plain words", () => {
    const content = { ...(full[type] as object), heading: '<img src=x onerror="alert(1)">' };
    const html = draw([raw(type, content)]);
    expect(html).toContain("&lt;img src=x");
    expect(html).not.toContain("<img src=x");
  });
});

describe("a page", () => {
  it("keeps its good sections when others are damaged or unknown", () => {
    let deep: unknown = { type: "paragraph" };
    for (let level = 0; level < 20_000; level++) deep = { type: "blockquote", content: [deep] };
    const list = [
      raw("text", full.text),
      raw("embed", {}),
      raw("__proto__", {}),
      null,
      "text",
      raw("text", { heading: "", body: { type: "doc", content: [deep] } }),
      raw("hero", { heading: "TEST last", intro: "", buttonLabel: "", buttonLink: "" }),
    ];
    expect(reasons(list)).toEqual([
      "ok", "unknown", "unknown", "damaged", "damaged", "damaged", "ok",
    ]);
    const html = draw(list);
    expect(html).toContain("TEST body");
    expect(html).toContain("TEST last");
    expect(reasons("nonsense")).toEqual(["damaged"]);
  });

  it("refuses a javascript: link on a button", () => {
    const content = { ...(full.hero as object), buttonLink: "javascript:alert(1)" };
    expect(reasons([raw("hero", content)])).toEqual(["damaged"]);
  });

  it("does not draw a hidden section", () => {
    expect(draw([raw("text", full.text, { hidden: true })])).not.toContain("TEST body");
  });

  it("has one h1: the first large heading, or else its title", () => {
    const two = draw([raw("text", full.text), raw("hero", full.hero), raw("hero", full.hero)]);
    expect(two.match(/<h1/g)).toHaveLength(1);
    expect(two).not.toContain("TEST page");
    expect(draw([raw("text", full.text)])).toMatch(/<h1[^>]*>TEST page/);
  });
});

describe("the slides of a large heading", () => {
  it("are added to what was saved before there were any, without changing it", () => {
    const [old] = good([raw("hero", firstHero)]);
    expect(old?.version).toBe(2);
    expect(old?.content).toEqual(full.hero);
  });

  it("are three at most", () => {
    const slide = { ...firstHero, headingNe: "", introNe: "", buttonLabelNe: "" };
    const withMore = (count: number) =>
      raw("hero", { ...slide, slides: Array(count).fill(slide) }, { version: 2, arrangement: "scene" });
    expect(reasons([withMore(2), withMore(3)])).toEqual(["ok", "damaged"]);
  });
});

describe("the contact section", () => {
  it("has the place name that the menu links to, once on a page", () => {
    const html = draw([raw("contact", full.contact), raw("contact", full.contact)]);
    expect(html.match(/id="contact"/g)).toHaveLength(1);
  });

  it("shows no icon for a site without a link", () => {
    const social = { facebook: "https://example.com/TEST", linkedin: "", instagram: "" };
    const html = renderToStaticMarkup(
      <PageSections
        title="TEST"
        sections={good([raw("contact", full.contact)])}
        images={{}}
        details={{ ...builtInDetails, social }}
      />,
    );
    expect(html).toContain('href="https://example.com/TEST"');
    expect(html).not.toContain("Instagram");
    expect(html).not.toContain("LinkedIn");
  });
});

describe("the newest items", () => {
  it("are not in the page, which is stored: only the link to all of them is", () => {
    expect(draw([raw("featured-research", full["featured-research"])])).toContain('href="/insights"');
    expect(draw([raw("featured-documents", full["featured-documents"])])).toContain('href="/documents"');
  });
});

describe("the home page made by the migrations", () => {
  const read = (file: string) => readFileSync(`supabase/migrations/${file}`, "utf8");
  const first = read("20261229110300_home_page.sql").split("$home$")[1] ?? "";
  const contact = JSON.parse(read("20261230100000_public_site.sql").split("$contact$")[1] ?? "");
  const before = JSON.parse(first) as { sections: { id: string }[] };
  const draft = {
    sections: before.sections.map((section) => (section.id.endsWith("0003") ? contact : section)),
  };

  it("is complete and has the wording it had before", () => {
    expect(reasons(draft.sections)).toEqual(["ok", "ok", "ok"]);
    for (const section of good(draft.sections)) {
      const missing = definitions[section.type].missing as unknown as (content: unknown) => object;
      expect(missing(section.content)).toEqual({});
    }
    const html = draw(draft.sections, "Home");
    for (const part of [
      "Investment research from Kathmandu.",
      "We do not give buy or sell recommendations.",
      "Get in touch",
      'href="mailto:investmentemergent@gmail.com"',
      'href="tel:+9779840329488"',
    ]) {
      expect(html).toContain(part);
    }
  });
});

describe("the home page and menu of the new design", () => {
  const file = readFileSync("supabase/migrations/20261230240000_landing_page.sql", "utf8");
  const part = (name: string) => JSON.parse(file.split(`$${name}$`)[1] ?? "");
  const home = part("home") as unknown[];

  it("are complete, and have what the menu links to", () => {
    expect(reasons(home)).toEqual(home.map(() => "ok"));
    for (const section of good(home)) {
      const missing = definitions[section.type].missing as unknown as (content: unknown) => object;
      expect(missing(section.content), section.type).toEqual({});
    }
    const html = draw(home, "Home");
    expect(html.match(/<h1/g)).toHaveLength(1);
    const { items } = part("menu") as { items: { label: string; href: string }[] };
    expect(items.map(({ label }) => label)).toEqual(["About", "Insights", "Documents", "Contact Us"]);
    for (const { href } of items) {
      if (href.startsWith("/#")) expect(html).toContain(`id="${href.slice(2)}"`);
      else expect(["/insights", "/documents"]).toContain(href);
    }
  });

  it("can be published by staff, although a text is still missing", () => {
    expect(file).toContain("PLACEHOLDER");
    expect(file).not.toContain("[PLACEHOLDER");
  });

  it("start from exactly what the earlier migrations made", () => {
    expect(part("old")).toHaveLength(3);
    expect(good(part("old"))[0]?.content).toMatchObject({ heading: "Investment research from Kathmandu." });
  });
});
