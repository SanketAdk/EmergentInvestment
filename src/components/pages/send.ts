import { type CommandInput, commandAddress, type Expected, publishedMark, type Reply } from "@/lib/pages/commands";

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

/** What a visitor gets at this address now: its publish time, or null for "not found". */
async function look(path: string): Promise<string | null | undefined> {
  try {
    const response = await fetch(path, { cache: "no-store", credentials: "omit" });
    if (response.status === 404) return null;
    if (!response.ok) return undefined;
    const page = new DOMParser().parseFromString(await response.text(), "text/html");
    return page.querySelector(`meta[name="${publishedMark}"]`)?.getAttribute("content") ?? undefined;
  } catch {
    return undefined;
  }
}

/** Looks a few times, because the site refreshes just after the change. */
export async function siteShows(expected: readonly Expected[]): Promise<boolean> {
  for (const wait of [0, 700, 1500, 3000]) {
    await new Promise((done) => setTimeout(done, wait));
    const found = await Promise.all(expected.map(({ path }) => look(path)));
    if (found.every((time, index) => time === expected[index]?.publishedAt)) return true;
  }
  return false;
}
