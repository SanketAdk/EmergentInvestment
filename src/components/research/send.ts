import { type Area, commandAddress } from "@/lib/research/area";
import type { CommandInput, Reply } from "@/lib/research/commands";

/** Sends one request from a research screen. It never throws and never leaves the page. */
export async function send(area: Area, command: CommandInput): Promise<Reply> {
  try {
    const response = await fetch(commandAddress(area), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(command),
    });
    return (await response.json()) as Reply;
  } catch {
    return {
      result: "failed",
      message: "There was no clear answer. Check your connection and try again.",
    };
  }
}
