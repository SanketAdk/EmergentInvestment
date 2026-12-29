import "server-only";
import { isDeepStrictEqual } from "node:util";
import { logActivity, notLogged } from "@/lib/activity-log";
import type { Json } from "@/lib/database.types";
import { addressProblem } from "@/lib/pages/address";
import { formatFullDate } from "@/lib/research-list";
import { safeReason } from "@/lib/supabase/safe-reason";
import { userClient } from "@/lib/supabase/user-client";
import { cleanUpPdfs } from "./clean-up-pdfs";
import type { Command, Reply } from "./commands";
import { dayInKathmandu } from "./dates";
import { checkDraft, hasDamagedText, type ItemDraft, newDraft, readStored } from "./draft";
import { itemPath } from "./kinds";
import { findItem, findPdf, findVersion, type StoredItem } from "./read";

/*
 * Runs one request from the research screens, as the signed-in owner, so the
 * database applies its rules too. The caller has already been confirmed.
 * Nothing has to be refreshed: the public research pages are never stored.
 */

const gone: Reply = { result: "failed", message: "This item no longer exists." };
const notDone: Reply = {
  result: "failed",
  message: "It did not finish. Check your connection and try again.",
};
// It may be an exclusive item, which this area does not show. That is no secret to the owner.
const taken = { address: "Another item already uses this address." };
const pdfGone = { file: "This PDF no longer exists. Upload it again." };

// From the functions in the database.
const codes = { noSuchItem: "EI404", savedElsewhere: "EI409", taken: "23505" } as const;

async function logged(
  action: Parameters<typeof logActivity>[0],
  item: { id: string; title: string },
  message: string,
): Promise<string> {
  const ok = await logActivity(action, { id: item.id, label: item.title });
  return ok ? message : `${message} ${notLogged}`;
}

function failed(what: string, error: unknown): Reply {
  console.error(`${what} failed:`, safeReason(error));
  return (error as { code?: unknown }).code === codes.noSuchItem ? gone : notDone;
}

/** Saves a new version, unless nothing changed. Answers with the item as it is then. */
async function store(
  item: StoredItem,
  opened: string,
  draft: ItemDraft,
): Promise<{ item: StoredItem } | { reply: Reply }> {
  const elsewhere = (version: StoredItem["version"]) => ({
    reply: { result: "saved-elsewhere", version } as const,
  });
  if (item.version.id !== opened) return elsewhere(item.version);
  if (isDeepStrictEqual(item.content, draft)) return { item };

  const { error } = await (await userClient()).rpc("save_publication_draft", {
    target_publication: item.id,
    opened_revision: opened,
    new_content: draft as unknown as Json,
  });
  if (error && error.code !== codes.savedElsewhere) return { reply: failed("Saving an item", error) };
  const now = await findItem(item.id);
  if (!now) return { reply: gone };
  return error ? elsewhere(now.version) : { item: now };
}

async function save(request: Extract<Command, { do: "save" }>): Promise<Reply> {
  const item = await findItem(request.id);
  if (!item) return gone;
  const checked = checkDraft(request.item, { kind: item.kind, complete: false });
  if ("problems" in checked) return { result: "problems", problems: checked.problems };
  const stored = await store(item, request.opened, checked.draft);
  if ("reply" in stored) return stored.reply;
  return {
    result: "done",
    message: "Draft saved. Visitors do not see it until you publish.",
    version: stored.item.version,
    state: stored.item.state,
  };
}

async function publish(request: Extract<Command, { do: "publish" }>): Promise<Reply> {
  const item = await findItem(request.id);
  if (!item) return gone;
  const checked = checkDraft(request.item, { kind: item.kind, complete: true });
  if ("problems" in checked) return { result: "problems", problems: checked.problems };
  const { draft } = checked;
  // The database would publish an article without its PDF, and say nothing.
  if (draft.fileId && !(await findPdf(item.id, draft.fileId))) {
    return { result: "problems", problems: pdfGone };
  }
  const stored = await store(item, request.opened, draft);
  if ("reply" in stored) return stored.reply;

  const { version } = stored.item;
  const { error } = await (await userClient()).rpc("publish_publication", {
    target_publication: item.id,
    opened_revision: version.id,
  });
  if (error?.code === codes.savedElsewhere) {
    const now = await findItem(item.id);
    return now ? { result: "saved-elsewhere", version: now.version } : gone;
  }
  if (error) {
    failed("Publishing an item", error);
    return {
      result: "failed",
      message: "Your draft is saved, but it was not published. Try again.",
      version,
    };
  }
  const isLater = draft.date > dayInKathmandu();
  return {
    result: "done",
    message: await logged(
      "research.published",
      stored.item,
      isLater
        ? `Published. Visitors see it from ${formatFullDate(draft.date)}, and not before.`
        : "Published. Visitors can see it now.",
    ),
    version,
    state: isLater ? "scheduled" : "live",
  };
}

async function restore(request: Extract<Command, { do: "restore" }>): Promise<Reply> {
  const item = await findItem(request.id);
  const old = item && (await findVersion(item.id, request.from));
  if (!item || !old) return gone;
  const checked = checkDraft(readStored(old.content), { kind: item.kind, complete: false });
  if ("problems" in checked || hasDamagedText(old.content)) {
    return { result: "failed", message: "This version is damaged and cannot be restored." };
  }
  const stored = await store(item, request.opened, checked.draft);
  if ("reply" in stored) return stored.reply;
  return {
    result: "done",
    message: `The version of ${old.savedAt} is now the newest draft. Visitors do not see it until you publish.`,
    version: stored.item.version,
    state: stored.item.state,
  };
}

async function add({ kind, title, address }: Extract<Command, { do: "add" }>): Promise<Reply> {
  const problem = addressProblem(address);
  if (problem) return { result: "problems", problems: { address: problem } };
  const { data, error } = await (await userClient()).rpc("create_publication", {
    new_kind: kind,
    // Said here on purpose, and not left to the default of the database.
    new_visibility: "public",
    new_slug: address,
    new_content: newDraft(title, dayInKathmandu()) as unknown as Json,
  });
  if (error?.code === codes.taken) return { result: "problems", problems: taken };
  if (error) return failed("Adding an item", error);
  return {
    result: "done",
    message: await logged("research.added", { id: data, title }, "Added."),
    id: data,
  };
}

async function unpublish({ id }: { id: string }): Promise<Reply> {
  const item = await findItem(id);
  if (!item) return gone;
  const { error } = await (await userClient()).rpc("unpublish_publication", {
    target_publication: id,
  });
  if (error) return failed("Taking an item off the site", error);
  return {
    result: "done",
    message: await logged(
      "research.unpublished",
      item,
      "Taken off the site. It is kept here as a draft.",
    ),
    state: "draft",
  };
}

async function move({ id, address, confirmed }: Extract<Command, { do: "move" }>): Promise<Reply> {
  const problem = addressProblem(address);
  if (problem) return { result: "problems", problems: { address: problem } };
  const item = await findItem(id);
  if (!item) return gone;
  if (item.slug === address) {
    return { result: "problems", problems: { address: "This item already has this address." } };
  }
  if (item.state !== "draft" && !confirmed) {
    return {
      result: "problems",
      problems: { confirmed: "Tick this box to change the address of an item that is published." },
    };
  }
  const { error } = await (await userClient()).rpc("set_publication_address", {
    target_publication: id,
    new_slug: address,
  });
  if (error?.code === codes.taken) return { result: "problems", problems: taken };
  if (error) return failed("Changing an address", error);
  return {
    result: "done",
    message: await logged(
      "research.address-changed",
      item,
      `The address is now ${itemPath(item.kind, address)}.`,
    ),
  };
}

const sameWords = (text: string) => text.trim().replace(/\s+/g, " ");

async function remove({ id, title }: { id: string; title: string }): Promise<Reply> {
  const item = await findItem(id);
  if (!item) return gone;
  if (sameWords(title) !== sameWords(item.title)) {
    return {
      result: "problems",
      problems: { title: "This is not the title of the item as shown above." },
    };
  }
  const { data, error } = await (await userClient())
    .from("publications")
    .delete()
    .eq("id", id)
    .select("id");
  if (error) return failed("Deleting an item", error);
  if (data.length === 0) return gone;
  // Nobody can open the files from here on, even if removing them fails.
  const clean = await cleanUpPdfs();
  const message = `“${item.title}” is deleted.`;
  return {
    result: "done",
    message: await logged(
      "research.deleted",
      item,
      clean
        ? message
        : `${message} Its PDF files are still stored, but nobody can open them. They are removed the next time you add or delete a PDF.`,
    ),
  };
}

export async function runCommand(request: Command): Promise<Reply> {
  try {
    switch (request.do) {
      case "add":
        return await add(request);
      case "save":
        return await save(request);
      case "publish":
        return await publish(request);
      case "unpublish":
        return await unpublish(request);
      case "move":
        return await move(request);
      case "delete":
        return await remove(request);
      case "restore":
        return await restore(request);
    }
  } catch (error) {
    console.error("A research request failed:", safeReason(error));
    return notDone;
  }
}
