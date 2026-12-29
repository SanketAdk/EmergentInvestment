import { afterEach, expect, it, vi } from "vitest";
import { firstBytes } from "./first-bytes";
import { startsLikePdf } from "./pdf-rules";

afterEach(() => vi.unstubAllGlobals());

/** Sends the text in pieces, and never ends by itself. */
const open = (...pieces: string[]) =>
  new ReadableStream<Uint8Array>({
    start(control) {
      for (const piece of pieces) control.enqueue(new TextEncoder().encode(piece));
    },
  });

it("answers when Next.js has kept a second copy of the answer", async () => {
  // Cancelling one of two copies does not settle until the other is cancelled too.
  const [ours, theirs] = open("%PDF-1.4 TEST").tee();
  const ask = vi.fn<typeof fetch>(async () => new Response(ours));
  vi.stubGlobal("fetch", ask);
  expect(startsLikePdf(await firstBytes("https://example.com/x"))).toBe(true);
  // The way to ask Next.js for no second copy.
  expect(ask.mock.calls[0]?.[1]?.signal).toBeInstanceOf(AbortSignal);
  expect(theirs.locked).toBe(false);
});

it("puts small pieces together, and stops early", async () => {
  vi.stubGlobal("fetch", async () => new Response(open("%P", "DF", "-1.4")));
  expect(startsLikePdf(await firstBytes("https://example.com/x"))).toBe(true);
});

it("fails when the file cannot be read", async () => {
  vi.stubGlobal("fetch", async () => new Response("no", { status: 400 }));
  await expect(firstBytes("https://example.com/x")).rejects.toThrow();
});
