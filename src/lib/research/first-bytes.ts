/**
 * The start of a file, and never the whole of it: it may be 50 MB, and the
 * server has little memory.
 */
export async function firstBytes(address: string): Promise<Uint8Array> {
  const response = await fetch(address, {
    headers: { Range: "bytes=0-1023" },
    cache: "no-store",
    // Next.js keeps a second copy of an answer, unless the request has a signal.
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok || !response.body) throw new Error("The start of a PDF was not read.");
  const reader = response.body.getReader();
  let found = new Uint8Array();
  while (found.length < 5) {
    const { done, value } = await reader.read();
    if (done) break;
    const longer = new Uint8Array(found.length + value.length);
    longer.set(found);
    longer.set(value, found.length);
    found = longer;
  }
  // Never wait for this. When a second copy of the answer exists, it settles only
  // once that copy is cancelled too, and the owner's upload would never finish.
  reader.cancel().catch(() => {});
  return found;
}
