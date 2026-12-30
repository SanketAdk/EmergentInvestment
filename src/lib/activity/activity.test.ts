import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { actionLabels } from "./labels";
import { activityFilter, startOfDay } from "./list";

describe("the activity log", () => {
  it("has words for every action that is ever written, also by the old scripts", () => {
    const written = ["src/lib/activity-log.ts", "src/lib/auth/actions.ts"]
      .flatMap((file) => [...readFileSync(file, "utf8").matchAll(/"([a-z]+\.[a-z-]+)"/g)])
      .map((match) => match[1]);
    const before = ["created", "password-changed", "authenticator-added", "authenticator-removed", "authenticator-reset"];
    for (const name of before) written.push(`owner.${name}`);
    expect(new Set(written)).toEqual(new Set(Object.keys(actionLabels)));
  });

  it("starts a day at midnight in Kathmandu", () => {
    expect(startOfDay("2020-03-01")).toBe("2020-02-29T18:15:00.000Z");
    expect(startOfDay("2020-02-29", 1)).toBe("2020-02-29T18:15:00.000Z");
  });

  it("treats a filter that makes no sense as no filter", () => {
    const raw = { about: "__proto__", from: "2020-02-31", to: ["x"], page: "-1" };
    expect(activityFilter.parse(raw)).toEqual({ about: "", from: "", to: "", page: 1 });
    expect(activityFilter.parse({ about: "pages", from: "2020-02-01" })).toEqual({
      about: "pages",
      from: "2020-02-01",
      to: "",
      page: 1,
    });
  });
});
