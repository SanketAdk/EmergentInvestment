import {
  type CommandInput,
  commandAddress,
  type Expected,
  menuMarkName,
  publishedMark,
  type Reply,
} from "@/lib/pages/commands";

/** Sends one request from a page screen. It never throws and never leaves the page. */
export async function send(command: CommandInput): Promise<Reply> {
  try {
    const response = await fetch(commandAddress, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(command),
    });
    return (await response.json()) as Reply;
  } catch {
    return {
      result: "failed",
      message: "There was no clear answer. Check your connection and try again.",
    };
  }
}

type Seen = { publishedAt?: string | null; menu?: string };

/** What a visitor gets at this address now. Null as publish time means "not found". */
async function look(path: string): Promise<Seen | null> {
  try {
    const response = await fetch(path, { cache: "no-store", credentials: "omit" });
    if (response.status === 404) return { publishedAt: null };
    if (!response.ok) return null;
    const page = new DOMParser().parseFromString(await response.text(), "text/html");
    return {
      publishedAt: page.querySelector(`meta[name="${publishedMark}"]`)?.getAttribute("content") ?? undefined,
      menu: page.querySelector(`[${menuMarkName}]`)?.getAttribute(menuMarkName) ?? undefined,
    };
  } catch {
    return null;
  }
}

const isAsExpected = (seen: Seen | null, { publishedAt, menu }: Expected) =>
  seen !== null &&
  (publishedAt === undefined || seen.publishedAt === publishedAt) &&
  (menu === undefined || seen.menu === menu);

/** Looks a few times, because the site refreshes just after the change. */
export async function siteShows(expected: readonly Expected[]): Promise<boolean> {
  for (const wait of [0, 700, 1500, 3000]) {
    await new Promise((done) => setTimeout(done, wait));
    const found = await Promise.all(
      expected.map(async (page) => isAsExpected(await look(page.path), page)),
    );
    if (found.every(Boolean)) return true;
  }
  return false;
}
