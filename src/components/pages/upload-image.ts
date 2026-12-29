import {
  type ImageReply,
  type ImageRequest,
  imageRequestAddress,
  type ImageType,
  imageTypes,
  longestSide,
  mostBytes,
} from "@/lib/images/rules";
import type { ImageUse } from "@/lib/rich-text/schema";

type Answer = { image: ImageUse } | { signedOut: true } | { error: string };

const notUsable = "This file cannot be opened as an image. Choose a JPEG, PNG or WebP image.";
const offline = "The image was not added. Check your connection and try again.";

const allowed: readonly string[] = Object.values(imageTypes);
export const acceptedTypes = allowed.join(",");

/** Never throws and never leaves the page. */
export async function uploadImage(
  file: File,
  { alt, decorative }: { alt: string; decorative: boolean },
): Promise<Answer> {
  if (!allowed.includes(file.type)) return { error: notUsable };
  const small = await redraw(file).catch(() => null);
  if (!small) return { error: notUsable };
  if (small.size > mostBytes) return { error: "This image is too large. Choose a smaller one." };

  try {
    const place = await ask({ do: "start", type: small.type as ImageType });
    if (place.result !== "ready") return refusal(place);
    // In the form that the storage service expects. Never through our own server.
    const body = new FormData();
    body.append("cacheControl", "3600");
    body.append("", small);
    const sent = await fetch(place.address, {
      method: "PUT",
      headers: { "x-upsert": "false" },
      body,
    });
    if (!sent.ok) return { error: offline };
    const added = await ask({ do: "finish", name: place.name, alt, decorative });
    if (added.result !== "added") return refusal(added);
    return { image: { mediaId: added.id, alt, decorative } };
  } catch {
    return { error: offline };
  }
}

function refusal(reply: ImageReply): Answer {
  if (reply.result === "signed-out") return { signedOut: true };
  return { error: reply.result === "failed" ? reply.message : offline };
}

async function ask(request: ImageRequest): Promise<ImageReply> {
  const response = await fetch(imageRequestAddress, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(request),
  });
  return (await response.json()) as ImageReply;
}

/**
 * Draws the image again, no larger than the site needs. That also leaves out what
 * a camera hides in a photo, such as the place where it was taken.
 */
async function redraw(file: File): Promise<Blob | null> {
  const picture = await createImageBitmap(file);
  try {
    let result: Blob | null = null;
    for (const side of [longestSide, 1400, 1000]) {
      const scale = Math.min(1, side / Math.max(picture.width, picture.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(picture.width * scale));
      canvas.height = Math.max(1, Math.round(picture.height * scale));
      const context = canvas.getContext("2d");
      if (!context) return null;
      context.imageSmoothingQuality = "high";
      context.drawImage(picture, 0, 0, canvas.width, canvas.height);
      result = await encode(canvas, file.type);
      if (result && result.size <= mostBytes) break;
    }
    return result;
  } finally {
    picture.close();
  }
}

async function encode(canvas: HTMLCanvasElement, original: string): Promise<Blob | null> {
  const as = (type: string) =>
    new Promise<Blob | null>((done) => canvas.toBlob(done, type, 0.88));
  const webp = await as(imageTypes.webp);
  // Safari cannot write WebP, and gives a PNG instead. For a photo that is far too large.
  if (webp?.type === imageTypes.webp) return webp;
  return as(original === imageTypes.jpg ? imageTypes.jpg : imageTypes.png);
}
