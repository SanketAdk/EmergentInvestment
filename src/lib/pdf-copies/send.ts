/*
 * Sends a finished copy in small pieces, as fast as the reader takes them. Vercel
 * allows large answers only in this form. The copy stays in memory until it has
 * been sent, so there is a limit to how many can be on their way.
 */

const pieceBytes = 64 * 1024;
const mostAtOnce = 20;
let sending = 0;

export const canSendMore = (): boolean => sending < mostAtOnce;

/** For a header: an old browser gets plain letters, and every other one the real name. */
export function attachment(name: string): string {
  const plain = name.replace(/[^\x20-\x7e]|["\\%]/g, "_");
  const full = encodeURIComponent(name).replace(
    /['()*]/g,
    (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `attachment; filename="${plain}"; filename*=UTF-8''${full}`;
}

export function inPieces(bytes: Uint8Array): ReadableStream<Uint8Array> {
  let left: Uint8Array | null = bytes;
  let at = 0;
  const end = () => {
    if (left) sending--;
    left = null;
  };
  sending++;
  return new ReadableStream<Uint8Array>(
    {
      pull(control) {
        if (!left) return control.close();
        control.enqueue(left.subarray(at, at + pieceBytes));
        at += pieceBytes;
        if (at >= left.length) {
          end();
          control.close();
        }
      },
      // The reader went away.
      cancel: end,
    },
    { highWaterMark: 1 },
  );
}
