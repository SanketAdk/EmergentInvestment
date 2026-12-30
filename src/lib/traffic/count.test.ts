import { beforeEach, describe, expect, it, vi } from "vitest";
import { isPrivatePath } from "@/lib/security-headers";
import { isRobot, visitKeys } from "./count";

vi.mock("@/lib/supabase/visitor-client", () => ({ visitorClient: vi.fn() }));
beforeEach(() => vi.stubEnv("LOGIN_THROTTLE_SECRET", "FAKE-only-for-tests-on-this-computer"));

const visitor = { address: "192.0.2.1", userAgent: "TEST browser" };
// Late in the evening of 31 January in Kathmandu, and just after midnight.
const january = new Date("2020-01-31T18:00:00Z");
const february = new Date("2020-01-31T18:30:00Z");

describe("what is counted of a visit", () => {
  it("is a point of the day and of the month, and nothing of the visitor", () => {
    const keys = visitKeys(visitor, january);
    expect(visitKeys(visitor, january)).toEqual(keys);
    for (const point of [keys.day_point, keys.month_point]) {
      expect(Number.isInteger(point) && point >= 0 && point < 16384).toBe(true);
    }
    expect(keys.address_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(keys)).not.toContain("192.0");
  });

  it("changes with the day and the month of Kathmandu, and with the visitor", () => {
    const keys = visitKeys(visitor, january);
    const later = visitKeys(visitor, february);
    expect(later.day_point).not.toBe(keys.day_point);
    expect(later.month_point).not.toBe(keys.month_point);
    expect(visitKeys({ ...visitor, address: "192.0.2.2" }, january).day_point).not.toBe(keys.day_point);
    expect(visitKeys({ ...visitor, userAgent: "other" }, january).day_point).not.toBe(keys.day_point);
  });

  it("spreads visitors evenly", () => {
    const seen = new Set(
      Array.from({ length: 2000 }, (_, n) => visitKeys({ ...visitor, address: `TEST ${n}` }, january).day_point),
    );
    // About 1883 different points are expected of 2000 visitors.
    expect(seen.size).toBeGreaterThan(1820);
  });
});

describe("programs", () => {
  it.each([
    null, "", "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)", "curl/8.5.0",
    "facebookexternalhit/1.1", "Mozilla/5.0 (X11; Linux x86_64) HeadlessChrome/140.0.0.0 Safari/537.36",
  ])("leaves out %s", (text) => expect(isRobot(text)).toBe(true));

  it.each([
    "Mozilla/5.0 (Linux; Android 15; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36",
    "Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0",
  ])("counts %s", (text) => expect(isRobot(text)).toBe(false));
});

it("knows the private areas, where nothing is ever counted", () => {
  for (const path of ["/admin", "/admin/no-such", "/investors/x", "/portal", "/login", "/files/x"]) {
    expect(isPrivatePath(path), path).toBe(true);
  }
  for (const path of ["/", "/administration", "/insights/admin"]) expect(isPrivatePath(path), path).toBe(false);
});
