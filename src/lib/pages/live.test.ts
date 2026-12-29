import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readLivePage } from "./live";

const answer = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

const section = (heading: string) => ({
  id: randomUUID(),
  type: "hero",
  version: 1,
  hidden: false,
  theme: "light",
  arrangement: "left",
  content: { heading, intro: "", buttonLabel: "", buttonLink: "" },
});
const row = (sections: unknown) => ({
  title: "TEST",
  search_title: null,
  search_description: null,
  sections,
});

const database = vi.fn<typeof fetch>();
const log = vi.fn();

beforeEach(() => {
  vi.stubEnv("SUPABASE_URL", "http://127.0.0.1:1");
  vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_FAKE");
  vi.stubGlobal("fetch", database);
  vi.spyOn(console, "error").mockImplementation(log);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  database.mockReset();
  log.mockReset();
});

describe("readLivePage", () => {
  it("answers null only when the database says there is no such page", async () => {
    database.mockResolvedValue(answer([]));
    expect(await readLivePage("no-such-page")).toBeNull();
  });

  it("throws when the database cannot be reached", async () => {
    database.mockRejectedValue(new TypeError("fetch failed"));
    await expect(readLivePage("unreachable")).rejects.toThrow("could not be read");
    expect(database).toHaveBeenCalledTimes(1);
  });

  it("throws when the database answers with an error", async () => {
    for (const status of [401, 500, 503, 540]) {
      database.mockResolvedValue(answer({ message: "x" }, status));
      await expect(readLivePage(`status-${status}`), String(status)).rejects.toThrow(
        "could not be read",
      );
    }
  });

  it("throws when only the images cannot be read", async () => {
    const image = {
      ...section(""),
      type: "text-image",
      arrangement: "image-left",
      content: {
        heading: "x",
        body: { type: "doc", content: [] },
        image: { mediaId: randomUUID(), alt: "x", decorative: false },
      },
    };
    database.mockResolvedValueOnce(answer([row([image])]));
    database.mockResolvedValueOnce(answer({ message: "x" }, 503));
    await expect(readLivePage("no-images")).rejects.toThrow("could not be read");
  });

  it("leaves out a damaged section and logs its place without its content", async () => {
    const damaged = { ...section("PRIVATE WORDS"), arrangement: "PRIVATE WORDS" };
    const unknown = { ...section("PRIVATE WORDS"), type: "PRIVATE WORDS" };
    database.mockResolvedValue(answer([row([section("Good"), damaged, unknown, null])]));
    const page = await readLivePage("damaged");
    expect(page?.sections.map(({ content }) => content.heading)).toEqual(["Good"]);
    const lines = log.mock.calls.map((call) => call.join(" "));
    expect(lines).toEqual([
      'Page "damaged": section 2 was left out (damaged).',
      'Page "damaged": section 3 was left out (unknown).',
      'Page "damaged": section 4 was left out (damaged).',
    ]);
  });

  it("never asks as anyone but a visitor", async () => {
    database.mockResolvedValue(answer([]));
    await readLivePage("as-visitor");
    const headers = new Headers(database.mock.calls[0]?.[1]?.headers);
    expect(headers.get("apikey")).toBe("sb_publishable_FAKE");
    expect(headers.get("cookie")).toBeNull();
  });
});
