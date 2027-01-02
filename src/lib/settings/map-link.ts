/*
 * The link to the office map. It is followed once, when the owner saves it,
 * because a short link does not say which place it means. Nothing here runs
 * for a visitor.
 */

/** Exact hosts, and where on them a map is. */
const mapHosts: Record<string, (path: string) => boolean> = {
  "maps.app.goo.gl": (path) => path.length > 1,
  "maps.google.com": () => true,
  "www.google.com": (path) => /^\/maps(\/|$)/.test(path),
  "google.com": (path) => /^\/maps(\/|$)/.test(path),
};

/** The address, if it is https and on Google Maps, and otherwise null. */
function mapsUrl(text: string): URL | null {
  if (/\s/.test(text) || !URL.canParse(text)) return null;
  const url = new URL(text);
  // `host` holds a port as well, so another port is refused.
  const isMap = Object.hasOwn(mapHosts, url.host) && mapHosts[url.host]!(url.pathname);
  return url.protocol === "https:" && !url.username && !url.password && isMap ? url : null;
}

export const isMapLink = (text: string): boolean => mapsUrl(text) !== null;

/** How Google numbers a place. */
const placeId = /0x[0-9a-f]{1,16}:0x[0-9a-f]{1,16}/i;
const isPlaceId = (place: string) => new RegExp(`^${placeId.source}$`, "i").test(place);

function decoded(text: string): string {
  try {
    return decodeURIComponent(text.replaceAll("+", " ")).trim();
  } catch {
    return "";
  }
}

/** What the address shows: the number of a place, a name, or coordinates. */
function placeIn(url: URL): string | null {
  const id = placeId.exec(`${url.searchParams.get("ftid") ?? ""} ${decoded(url.pathname)}`)?.[0];
  if (id) return id.toLowerCase();
  const asked = url.searchParams.get("q") ?? url.searchParams.get("query");
  const named = /^\/maps\/(?:place|search)\/([^/@]+)/.exec(url.pathname)?.[1];
  const middle = /\/@(-?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?)/.exec(url.pathname)?.[1];
  const place = asked?.trim() || decoded(named ?? "") || middle;
  return place ? place.slice(0, 300) : null;
}

const mostRedirects = 5;

/**
 * The place that a link leads to, or null. Each address is checked before it is
 * asked for, so this never sends a request to anything but Google Maps.
 */
export async function findPlace(link: string, ask: typeof fetch = fetch): Promise<string | null> {
  const signal = AbortSignal.timeout(8000);
  let url = mapsUrl(link);
  try {
    for (let step = 0; url && step <= mostRedirects; step += 1) {
      const place = placeIn(url);
      if (place) return place;
      if (step === mostRedirects) return null;
      const answer = await ask(url, { redirect: "manual", signal, cache: "no-store" });
      await answer.body?.cancel();
      const next = answer.status >= 300 && answer.status < 400 ? answer.headers.get("location") : null;
      url = next && URL.canParse(next, url) ? mapsUrl(new URL(next, url).href) : null;
    }
  } catch {
    // Google does not answer, or not in time.
  }
  return null;
}

/** The address of Google's map without a key. The policy of public pages allows this one only. */
export const mapFrame = "https://www.google.com/maps/embed";

export function mapFrameAddress(place: string): string {
  // "!" separates the parts, and "*" marks an escape.
  const text = place.replaceAll("*", "*2A").replaceAll("!", "*21");
  const pb = isPlaceId(place) ? `!1m3!3m2!1m1!1s${place}` : `!1m2!2m1!1s${text}`;
  return `${mapFrame}?${new URLSearchParams({ pb })}`;
}
