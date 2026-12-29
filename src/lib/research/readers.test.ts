import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { areas, readingPath, stateLabel } from "./area";
import { hasNoReaders, readersText, sameReaders } from "./readers";

const [a, b] = [randomUUID(), randomUUID()];
const nobody = { everyone: false, investors: [] };
const all = { everyone: true, investors: [] };

describe("the readers of an item", () => {
  it("are said in words", () => {
    expect(readersText(nobody)).toBe("Nobody can read it yet");
    expect(readersText({ everyone: false, investors: [a] })).toBe("1 investor can read it");
    expect(readersText({ everyone: false, investors: [a, b] })).toBe("2 investors can read it");
    expect(readersText(all)).toBe("All investors can read it");
    expect([nobody, all].map(hasNoReaders)).toEqual([true, false]);
  });

  it("are the same in any order, and nobody is not everyone", () => {
    expect(
      sameReaders({ everyone: false, investors: [a, b] }, { everyone: false, investors: [b, a] }),
    ).toBe(true);
    expect(sameReaders(nobody, all)).toBe(false);
  });
});

describe("the two areas", () => {
  it("never share a kind of item", () => {
    const shared = areas.public.visibility.filter((kind) =>
      (areas.exclusive.visibility as readonly string[]).includes(kind),
    );
    expect(shared).toEqual([]);
  });

  it("never give an exclusive item a public address", () => {
    expect(readingPath("exclusive", "article", "x")).toBe("/portal/research/x");
    expect(readingPath("public", "article", "x")).toBe("/insights/x");
    expect(stateLabel("exclusive", "draft")).toBe("Draft, not in the portal");
  });
});
