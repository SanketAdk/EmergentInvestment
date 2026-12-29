import { z } from "zod";
import { tidyAddress } from "./address";
import { pageTitle, type Problems } from "./draft";
import type { PageState } from "./state";

/*
 * What the owner's page screens ask the server, and what it answers. They do
 * not use server actions: one of those sends an owner whose session has ended
 * to the login, and everything typed on the page would be lost.
 */

export const commandAddress = "/admin/pages/request";

const id = z.uuid();
const address = z.string().max(500).transform(tidyAddress);

export const command = z.discriminatedUnion("do", [
  z.object({ do: z.literal("add"), title: pageTitle, address, inMenu: z.boolean().default(true) }),
  z.object({ do: z.literal("save"), id, opened: id, page: z.unknown() }),
  z.object({ do: z.literal("publish"), id, opened: id, page: z.unknown() }),
  z.object({ do: z.literal("unpublish"), id }),
  z.object({ do: z.literal("hide"), id, hidden: z.boolean() }),
  z.object({ do: z.literal("move"), id, address, confirmed: z.boolean() }),
  z.object({ do: z.literal("delete"), id, title: z.string().max(500) }),
  // `from` is the old version. `opened` is the newest one that the owner saw.
  z.object({ do: z.literal("restore"), id, opened: id, from: id }),
  z.object({ do: z.literal("in-menu"), id, inMenu: z.boolean() }),
  // The whole menu screen. `opened` is the time of the menu that it started from.
  z.object({ do: z.literal("menu"), opened: z.iso.datetime({ offset: true }), menu: z.unknown() }),
  z.object({ do: z.literal("refresh") }),
]);
export type Command = z.output<typeof command>;
export type CommandInput = z.input<typeof command>;

/** One saved version. `savedAt` is ready to show. */
export type Version = { id: string; savedAt: string };

/** What the site should show at an address now. What is left out is not checked. */
export type Expected = {
  path: string;
  /** Null means "not found". */
  publishedAt?: string | null;
  /** The mark of the menu in the header. */
  menu?: string;
};

export type Reply =
  | {
      result: "done";
      message: string;
      /** The new page, after "add". */
      id?: string;
      version?: Version;
      state?: PageState;
      /** After "menu": what the next save starts from. */
      menuOpened?: string;
      /** For the browser to check on the site itself. */
      expected?: Expected[];
      /** An image that no page shows now is still public. "refresh" tries again. */
      imagesLeft?: boolean;
    }
  | { result: "problems"; problems: Problems }
  | { result: "saved-elsewhere"; version: Version }
  | { result: "signed-out" }
  /** With `version`, the draft was saved and only publishing failed. */
  | { result: "failed"; message: string; version?: Version };

/** The name of the meta tag in which a public page says when it was published. */
export const publishedMark = "page-published";
/** The attribute in which the public header says which menu it shows. */
export const menuMarkName = "data-menu";
