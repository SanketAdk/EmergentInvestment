import { type Area, uploadAddress } from "@/lib/research/area";
import {
  limitText,
  mostBytesIn,
  type PdfFile,
  type PdfReply,
  type PdfRequest,
  startsLikePdf,
} from "@/lib/research/pdf-rules";

export type UploadAnswer =
  | { result: "added"; file: PdfFile; note?: string }
  /** `sent` is where the file is, if it had arrived. A new try then only has to finish. */
  | { result: "interrupted"; sent?: string }
  | { result: "signed-out"; sent?: string }
  | { result: "cancelled" }
  | { result: "refused"; message: string };

type Options = {
  area: Area;
  item: string;
  file: File;
  /** From an earlier try. */
  sent?: string;
  signal: AbortSignal;
  /** From 0 to 1. */
  onProgress: (part: number) => void;
};

/** With nothing sent for this long, the connection is gone, whatever the browser thinks. */
export const quietLimit = 60_000;

/** What is wrong with a file before anything is sent, or null. */
export async function problemWith(area: Area, file: File): Promise<string | null> {
  if (file.size > mostBytesIn(area)) {
    return `This PDF is larger than ${limitText(area)}. Make it smaller first.`;
  }
  try {
    const start = new Uint8Array(await file.slice(0, 5).arrayBuffer());
    return startsLikePdf(start) ? null : "This file is not a PDF. Choose another one.";
  } catch {
    return "This file cannot be read. Choose it again.";
  }
}

/** Never throws and never leaves the page. */
export async function uploadPdf(options: Options): Promise<UploadAnswer> {
  const { area, item, file, signal, onProgress } = options;
  let { sent } = options;
  try {
    if (!sent) {
      const place = await ask(area, { do: "start", item }, signal);
      if (place.result !== "ready") return refusal(place);
      await put(place.address, file, signal, onProgress);
      sent = place.path;
    }
    const added = await ask(area, { do: "finish", item, path: sent, name: file.name }, signal);
    return added.result === "added" ? added : refusal(added, sent);
  } catch {
    return signal.aborted ? { result: "cancelled" } : { result: "interrupted", sent };
  }
}

function refusal(reply: PdfReply, sent?: string): UploadAnswer {
  if (reply.result === "signed-out") return { result: "signed-out", sent };
  if (reply.result === "refused") return { result: "refused", message: reply.message };
  return { result: "interrupted", sent };
}

async function ask(area: Area, request: PdfRequest, signal: AbortSignal): Promise<PdfReply> {
  const response = await fetch(uploadAddress(area), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(request),
    signal: AbortSignal.any([signal, AbortSignal.timeout(quietLimit)]),
  });
  return (await response.json()) as PdfReply;
}

/**
 * Straight to the storage service, never through our own server. fetch() cannot
 * say how much has been sent, so this uses the older way.
 */
function put(
  address: string,
  file: File,
  signal: AbortSignal,
  onProgress: (part: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    let quiet: ReturnType<typeof setTimeout> | undefined;
    const stop = () => request.abort();
    const listen = () => {
      clearTimeout(quiet);
      quiet = setTimeout(stop, quietLimit);
    };
    request.onloadend = () => {
      clearTimeout(quiet);
      signal.removeEventListener("abort", stop);
      if (request.status >= 200 && request.status < 300) resolve();
      else reject(new Error("The upload did not finish."));
    };
    request.upload.onprogress = ({ loaded, total }) => {
      listen();
      if (total > 0) onProgress(loaded / total);
    };
    signal.addEventListener("abort", stop);
    request.open("PUT", address);
    request.setRequestHeader("x-upsert", "false");
    // In the form that the storage service expects. The type is said here, because
    // some systems do not know it for a PDF.
    const body = new FormData();
    body.append("cacheControl", "3600");
    body.append("", new File([file], "file.pdf", { type: "application/pdf" }));
    listen();
    request.send(body);
    if (signal.aborted) stop();
  });
}
