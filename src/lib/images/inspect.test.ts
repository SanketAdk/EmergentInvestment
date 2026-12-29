import { describe, expect, it } from "vitest";
import { inspectImage } from "./inspect";

const bytes = (...parts: (string | number[])[]) =>
  new Uint8Array(
    parts.flatMap((part) =>
      typeof part === "string" ? [...part].map((letter) => letter.charCodeAt(0)) : part,
    ),
  );

const images = {
  png: bytes([0x89], "PNG\r\n\x1a\n", [0, 0, 0, 13], "IHDR", [0, 0, 7, 208, 0, 0, 3, 232]),
  // With a comment before the size, as cameras and editors write.
  jpeg: bytes([0xff, 0xd8, 0xff, 0xfe, 0, 4, 1, 2, 0xff, 0xc0, 0, 17, 8, 3, 232, 7, 208]),
  "lossy webp": bytes("RIFF", [0, 0, 0, 0], "WEBPVP8 ", [0, 0, 0, 0, 0, 0, 0], [0x9d, 1, 0x2a], [208, 7, 232, 3]),
  // 1999 in the first 14 bits, then 999.
  "lossless webp": bytes("RIFF", [0, 0, 0, 0], "WEBPVP8L", [0, 0, 0, 0, 0x2f], [0xcf, 0xc7, 0xf9, 0x00]),
  "extended webp": bytes("RIFF", [0, 0, 0, 0], "WEBPVP8X", [0, 0, 0, 0, 0, 0, 0, 0], [0xcf, 7, 0, 0xe7, 3, 0]),
};

describe("inspectImage", () => {
  it.each(Object.entries(images))("reads the kind and size of a %s", (name, file) => {
    const type = `image/${name.split(" ").at(-1)}`;
    expect(inspectImage(file)).toEqual({ type, width: 2000, height: 1000 });
    // From the middle of a larger buffer too.
    const shifted = new Uint8Array([9, 9, ...file]).subarray(2);
    expect(inspectImage(shifted)).toEqual({ type, width: 2000, height: 1000 });
  });

  it("refuses everything else, and files that end too early", () => {
    const others = ["", "<svg onload='alert(1)'/>", "<html><script></script></html>", "GIF89a......", "%PDF-1.7 ........."];
    for (const other of others) expect(inspectImage(bytes(other)), other).toBeNull();
    for (const [name, file] of Object.entries(images)) {
      for (let end = 0; end < file.length; end++) {
        expect(inspectImage(file.subarray(0, end)), `${name}, ${end} bytes`).toBeNull();
      }
    }
  });

  it("refuses an image without a size", () => {
    expect(inspectImage(images.png.map((byte, at) => (at >= 16 ? 0 : byte)))).toBeNull();
  });
});
