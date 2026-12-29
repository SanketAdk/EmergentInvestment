import "server-only";
import { randomUUID } from "node:crypto";
import { safeReason } from "@/lib/supabase/safe-reason";
import { userClient } from "@/lib/supabase/user-client";
import { inspectImage } from "./inspect";
import { type ImageReply, type ImageRequest, imageTypes, longestSide, mostBytes } from "./rules";

const failed = (message: string): ImageReply => ({ result: "failed", message });
const again = "The image was not added. Check your connection and try again.";

/** Adds an image as the signed-in owner. The caller has already been confirmed. */
export async function runImageRequest(request: ImageRequest): Promise<ImageReply> {
  try {
    return request.do === "start" ? await start(request.type) : await finish(request);
  } catch (error) {
    console.error("An image request failed:", safeReason(error));
    return failed(again);
  }
}

/** One address, for one new file. It cannot replace a file that is there. */
async function start(type: string): Promise<ImageReply> {
  const ending = Object.entries(imageTypes).find(([, value]) => value === type)?.[0];
  const name = `${randomUUID()}.${ending}`;
  const { data, error } = await (await userClient()).storage
    .from("private-files")
    .createSignedUploadUrl(name);
  if (error) throw error;
  return { result: "ready", address: data.signedUrl, name };
}

/** Looks inside the file that arrived. Only then does it become an image that can be used. */
async function finish({
  name,
  alt,
  decorative,
}: Extract<ImageRequest, { do: "finish" }>): Promise<ImageReply> {
  const client = await userClient();
  const files = client.storage.from("private-files");
  const { data: file, error } = await files.download(name);
  if (error) throw error;

  const found = inspectImage(new Uint8Array(await file.arrayBuffer()));
  const expected = imageTypes[name.split(".")[1] as keyof typeof imageTypes];
  if (
    !found ||
    found.type !== expected ||
    file.size > mostBytes ||
    Math.max(found.width, found.height) > longestSide
  ) {
    const removed = await files.remove([name]);
    // Then the clean-up finds it later.
    if (removed.error) console.error("A bad file was not removed:", safeReason(removed.error));
    return failed("This file is not an image that the site can use. Choose another one.");
  }

  const added = await client
    .from("media")
    .insert({
      path: name,
      alt,
      decorative,
      mime_type: found.type,
      width: found.width,
      height: found.height,
    })
    .select("id")
    .single();
  if (added.error) throw added.error;
  return { result: "added", id: added.data.id };
}
