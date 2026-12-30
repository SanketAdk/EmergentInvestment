import type { Page } from "@playwright/test";

/* Server actions, recorded from a real button and sent again by somebody else. */

export type Call = { path: string; headers: Record<string, string>; body: string };

const kept = ["next-action", "next-router-state-tree", "content-type", "accept"];

/** Opens a page and records what a button there would send, and stops it. */
export async function record(page: Page, path: string, press: () => Promise<void>): Promise<Call> {
  await page.goto(path, { waitUntil: "networkidle" });
  return recordHere(page, press, "stop");
}

export async function recordHere(
  page: Page,
  press: () => Promise<void>,
  then: "stop" | "let through",
): Promise<Call> {
  const caught = new Promise<Call>((resolve) => {
    void page.route("**/*", async (route) => {
      const request = route.request();
      const headers = request.headers();
      if (request.method() !== "POST" || !headers["next-action"]) return route.fallback();
      resolve({
        path: new URL(request.url()).pathname,
        headers: Object.fromEntries(kept.flatMap((name) => (headers[name] ? [[name, headers[name]]] : []))),
        // One character per byte.
        body: request.postDataBuffer()?.toString("latin1") ?? "",
      });
      return then === "stop" ? route.abort() : route.continue();
    });
  });
  await press();
  const call = await caught;
  await page.unrouteAll({ behavior: "ignoreErrors" });
  return call;
}

/** Sends a recorded call with this browser's own cookies, or with none. */
export async function send(page: Page, call: Call): Promise<string> {
  return page.evaluate(async ({ path, headers, body }) => {
    const bytes = Uint8Array.from(body, (character) => character.charCodeAt(0));
    const response = await fetch(path, { method: "POST", headers, body: bytes, redirect: "manual" });
    return response.text();
  }, call);
}
