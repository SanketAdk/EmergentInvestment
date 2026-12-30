import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { emptySlide } from "@/sections/hero/schema";
import { emptySection } from "@/sections/registry";
import { checkDraft } from "./draft";
import { pageState } from "./state";

const hero = (change: object = {}, content: object = {}) => {
  const section = emptySection("hero", randomUUID());
  return { ...section, ...change, content: { ...section.content, ...content } };
};
const page = (sections: unknown[], change: object = {}) => ({
  title: "TEST",
  searchTitle: "",
  searchDescription: "",
  sections,
  ...change,
});
const problems = (raw: unknown, complete = false) => {
  const checked = checkDraft(raw, { complete });
  return "problems" in checked ? checked.problems : {};
};

describe("checkDraft", () => {
  it("names the wrong field of a later slide", () => {
    const slide = { ...emptySlide(), heading: "x".repeat(161), buttonLink: "javascript:alert(1)" };
    const section = hero({}, { heading: "TEST", slides: [slide] });
    expect(Object.keys(problems(page([section]))).sort()).toEqual([
      `${section.id}.slides-0-buttonLink`,
      `${section.id}.slides-0-heading`,
    ]);
    const unfinished = hero({}, { heading: "TEST", slides: [{ ...emptySlide(), buttonLabel: "TEST" }] });
    expect(problems(page([unfinished]))).toEqual({});
    expect(Object.keys(problems(page([unfinished]), true)).sort()).toEqual([
      `${unfinished.id}.slides-0-buttonLink`,
      `${unfinished.id}.slides-0-heading`,
    ]);
  });

  it("lets an unfinished draft be saved but not published", () => {
    const section = hero();
    expect(problems(page([section]))).toEqual({});
    expect(problems(page([section]), true)).toEqual({
      [`${section.id}.heading`]: "Add a heading.",
    });
    expect(problems(page([]), true)).toHaveProperty("page");
  });

  it("does not ask for more in a section that visitors do not see", () => {
    const list = [hero({}, { heading: "TEST" }), hero({ hidden: true })];
    expect(problems(page(list), true)).toEqual({});
  });

  it("never publishes a text that still has to be written", () => {
    const waiting = hero({}, { heading: "TEST", intro: "[PLACEHOLDER: the text is not written yet.]" });
    expect(problems(page([waiting]))).toEqual({});
    expect(problems(page([waiting]), true)).toHaveProperty("page");
  });

  it("puts each message beside its field, in plain words", () => {
    const long = hero({}, { heading: "x".repeat(200) });
    const link = hero({}, { buttonLabel: "Go", buttonLink: "javascript:alert(1)" });
    const found = problems(page([long, link], { title: " ", searchTitle: "x".repeat(200) }));
    expect(found).toEqual({
      title: "Enter a title.",
      searchTitle: "This is too long. Use at most 120 characters.",
    });
    expect(problems(page([long, link]))).toEqual({
      [`${long.id}.heading`]: "This is too long. Use at most 160 characters.",
      [`${link.id}.buttonLink`]: expect.stringContaining("Use a full address"),
    });
  });

  it("refuses content that is unknown, damaged, repeated or far too long", () => {
    const section = hero();
    expect(problems(page([{ ...section, type: "embed" }]))).toHaveProperty(section.id);
    expect(problems(page(["x"]))).toHaveProperty("section-1");
    expect(problems(page([section, section]))).toHaveProperty(section.id);
    expect(problems(page(Array.from({ length: 61 }, () => hero())))).toHaveProperty("page");
    for (const raw of [null, "x", {}, { title: "x" }]) {
      expect("problems" in checkDraft(raw, { complete: false })).toBe(true);
    }
    const text = { ...emptySection("text", randomUUID()) };
    const paragraph = { type: "paragraph", content: [{ type: "text", text: "x".repeat(49_000) }] };
    const content = { heading: "", body: { type: "doc", content: Array(10).fill(paragraph) } };
    expect(problems(page([{ ...text, content }]))).toHaveProperty("page");
  });

  it("drops anything extra", () => {
    const checked = checkDraft(page([hero({ onclick: "alert(1)" }, { extra: "x" })], { more: 1 }), {
      complete: false,
    });
    expect(JSON.stringify(checked)).not.toMatch(/onclick|extra|more/);
  });
});

it("names where a page stands", () => {
  const live = { status: "published", hidden: false, latestIsPublished: true };
  expect(pageState(live)).toBe("live");
  expect(pageState({ ...live, latestIsPublished: false })).toBe("changed");
  expect(pageState({ ...live, hidden: true })).toBe("hidden");
  expect(pageState({ ...live, status: "draft" })).toBe("draft");
});
