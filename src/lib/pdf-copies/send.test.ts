import { describe, expect, it } from "vitest";
import { attachment, canSendMore, inPieces } from "./send";

const bytes = Uint8Array.from({ length: 200_000 }, (_, at) => at % 251);

describe("sending a copy", () => {
  it("sends every byte, in order", async () => {
    const answer = new Uint8Array(await new Response(inPieces(bytes)).arrayBuffer());
    expect(Buffer.from(answer).equals(Buffer.from(bytes))).toBe(true);
  });

  it("has a limit, and makes room when a copy was sent or the reader left", async () => {
    const open: ReadableStream[] = [];
    while (canSendMore()) open.push(inPieces(bytes));
    expect(open).toHaveLength(20);
    await open.pop()?.cancel();
    expect(canSendMore()).toBe(true);
    open.push(inPieces(bytes));
    expect(canSendMore()).toBe(false);
    await new Response(open.pop()).arrayBuffer();
    expect(canSendMore()).toBe(true);
    await Promise.all(open.map((one) => one.cancel()));
  });
});

it("puts any title in a header safely", () => {
  const header = attachment('टेस्ट "A"\r\nX: 1 (100%).pdf');
  expect(header).toMatch(/^[\x20-\x7e]+$/);
  expect(new Headers({ "Content-Disposition": header }).get("Content-Disposition")).toBe(header);
  const full = /filename\*=UTF-8''(.+)$/.exec(header)?.[1] ?? "";
  expect(decodeURIComponent(full)).toBe('टेस्ट "A"\r\nX: 1 (100%).pdf');
});
