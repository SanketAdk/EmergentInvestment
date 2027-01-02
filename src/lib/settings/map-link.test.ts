import { describe, expect, it, vi } from "vitest";
import { findPlace, isMapLink, mapFrameAddress } from "./map-link";

const short = "https://maps.app.goo.gl/TESTtest1";
const id = "0x39eb199f1f215911:0x86a47e8bcc5cdc10";

/** A pretend Google: each address leads to the next one. */
const leadsTo = (...next: (string | null)[]) => {
  const ask = vi.fn(async () => {
    const location = next.shift();
    return new Response(null, location ? { status: 302, headers: { location } } : { status: 200 });
  });
  return { ask, asked: () => (ask.mock.calls as unknown[][]).map(([url]) => String(url)) };
};

describe("the link to the office map", () => {
  it("takes addresses of Google Maps only", () => {
    for (const good of [
      `${short}?g_st=ic`,
      "https://www.google.com/maps/place/TEST/@27.7,85.3,17z",
      "https://google.com/maps?q=TEST",
      "https://maps.google.com?q=TEST",
    ]) {
      expect(isMapLink(good), good).toBe(true);
    }
    for (const bad of [
      "",
      "TEST",
      '<iframe src="https://www.google.com/maps/embed?pb=1"></iframe>',
      `${short} <b>x</b>`,
      "javascript:alert(1)",
      "data:text/html,https://www.google.com/maps",
      "http://www.google.com/maps",
      "https://www.google.com/",
      "https://www.google.com/mapsx",
      "https://www.google.com/url?q=https://example.com",
      "https://www.google.com/maps/../url?q=https://example.com",
      "https://www.google.com.example.com/maps",
      "https://example.com/maps?x=www.google.com",
      "https://www.google.com@example.com/maps",
      "https://someone@www.google.com/maps",
      "https://www.google.com:8443/maps",
      "https://maps.app.goo.gl/",
      "https://goo.gl/TEST",
      "https://127.0.0.1/maps",
    ]) {
      expect(isMapLink(bad), bad).toBe(false);
    }
  });

  it("reads the place from a full address without asking anybody", async () => {
    const { ask } = leadsTo();
    const place = (link: string) => findPlace(link, ask as never);
    expect(await place(`https://maps.google.com?q=TEST+House&ftid=${id}`)).toBe(id);
    expect(await place(`https://www.google.com/maps/place/TEST/@1.5,2.5,17z/data=!4m2!3m1!1s${id}!8m2`)).toBe(id);
    expect(await place("https://www.google.com/maps/place/TEST+House,+Kathmandu/@1.5,2.5,17z")).toBe("TEST House, Kathmandu");
    expect(await place("https://www.google.com/maps/search/?api=1&query=27.7,85.3")).toBe("27.7,85.3");
    expect(await place("https://www.google.com/maps/@27.7,85.3,17z")).toBe("27.7,85.3");
    expect(ask).not.toHaveBeenCalled();
  });

  it("follows a short link to its place, and no further", async () => {
    const { ask, asked } = leadsTo(`https://maps.google.com?q=TEST&ftid=${id}`, "https://www.google.com/maps");
    expect(await findPlace(short, ask as never)).toBe(id);
    expect(asked()).toEqual([short]);
    expect(ask).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ redirect: "manual" }));
  });

  it("checks every redirect before it is followed", async () => {
    for (const elsewhere of [
      "https://example.com/maps?q=TEST",
      "http://www.google.com/maps?q=TEST",
      "http://127.0.0.1:54321/maps",
      "https://www.google.com/url?q=https://example.com",
      "https://consent.google.com/maps?q=TEST",
      "file:///etc/passwd",
      "//example.com/maps",
    ]) {
      const first = leadsTo(elsewhere);
      expect(await findPlace(short, first.ask as never), elsewhere).toBeNull();
      expect(first.asked()).toEqual([short]);
      const second = leadsTo("https://www.google.com/maps", elsewhere);
      expect(await findPlace(short, second.ask as never), elsewhere).toBeNull();
      expect(second.asked()).toEqual([short, "https://www.google.com/maps"]);
    }
  });

  it("gives up on a circle, on no place and on no answer", async () => {
    const circle = leadsTo(...Array<string>(20).fill(short));
    expect(await findPlace(short, circle.ask as never)).toBeNull();
    expect(circle.ask).toHaveBeenCalledTimes(5);
    expect(await findPlace(short, leadsTo(null).ask as never)).toBeNull();
    expect(await findPlace(short, (() => Promise.reject(new Error("no"))) as never)).toBeNull();
    const never = leadsTo();
    expect(await findPlace("https://example.com/maps", never.ask as never)).toBeNull();
    expect(never.ask).not.toHaveBeenCalled();
  });

  it("makes the address of the frame, whatever the place is called", () => {
    const parts = (place: string) => {
      const url = new URL(mapFrameAddress(place));
      expect(url.origin + url.pathname).toBe("https://www.google.com/maps/embed");
      expect([...url.searchParams.keys()]).toEqual(["pb"]);
      return url.searchParams.get("pb");
    };
    expect(parts(id)).toBe(`!1m3!3m2!1m1!1s${id}`);
    expect(parts("डिल्लीबजार, काठमाडौं")).toBe("!1m2!2m1!1sडिल्लीबजार, काठमाडौं");
    expect(parts('a!1s&x=1#"*')).toBe('!1m2!2m1!1sa*211s&x=1#"*2A');
  });
});
