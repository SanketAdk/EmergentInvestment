import { z } from "zod";
import { tidyAddress } from "@/lib/pages/address";
import { itemTitle, type Problems } from "./draft";
import { readersShape } from "./readers";
import type { ItemState } from "./state";

/*
 * What the owner's research screens ask the server, and what it answers. As for
 * pages, these are not server actions, so that an owner whose session has ended
 * keeps what was typed.
 */

const id = z.uuid();
const address = z.string().max(500).transform(tidyAddress);

export const command = z.discriminatedUnion("do", [
  z.object({ do: z.literal("add"), kind: z.enum(["article", "document"]), title: itemTitle, address }),
  z.object({ do: z.literal("save"), id, opened: id, item: z.unknown() }),
  z.object({ do: z.literal("publish"), id, opened: id, item: z.unknown() }),
  z.object({ do: z.literal("unpublish"), id }),
  // Exclusive items only. `opened` is what the owner saw before the change.
  z.object({ do: z.literal("readers"), id, opened: readersShape, readers: readersShape }),
  z.object({ do: z.literal("move"), id, address, confirmed: z.boolean() }),
  // To the other side: from public to exclusive, or back.
  z.object({ do: z.literal("switch"), id, confirmed: z.boolean() }),
  z.object({ do: z.literal("delete"), id, title: z.string().max(500) }),
  // `from` is the old version. `opened` is the newest one that the owner saw.
  z.object({ do: z.literal("restore"), id, opened: id, from: id }),
]);
export type Command = z.output<typeof command>;
export type CommandInput = z.input<typeof command>;

/** One saved version. `savedAt` is ready to show. */
export type Version = { id: string; savedAt: string };

export type Reply =
  /** `id` is the new item, after "add". */
  | { result: "done"; message: string; id?: string; version?: Version; state?: ItemState }
  | { result: "problems"; problems: Problems }
  | { result: "saved-elsewhere"; version: Version }
  | { result: "signed-out" }
  /** With `version`, the draft was saved and only publishing failed. */
  | { result: "failed"; message: string; version?: Version };
