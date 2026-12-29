import "server-only";
import { isDeepStrictEqual } from "node:util";
import { logActivity, notLogged } from "@/lib/activity-log";
import type { Json } from "@/lib/database.types";
import { exclusiveImageMessage, exclusiveImageProblem, sharedImageCode } from "@/lib/images/exclusive-uses";
import { removeUnusedCopies } from "@/lib/images/public-copies";
import { addressProblem } from "@/lib/pages/address";
import { formatFullDate } from "@/lib/research-list";
import { safeReason } from "@/lib/supabase/safe-reason";
import { userClient } from "@/lib/supabase/user-client";
import { type Area, areas, readingPath } from "./area";
import { cleanUpPdfs } from "./clean-up-pdfs";
import type { Command, Reply } from "./commands";
import { dayInKathmandu } from "./dates";
import { checkDraft, hasDamagedText, imagesOf, type ItemDraft, newDraft, readStored } from "./draft";
import { findItem, findPdf, findVersion, type StoredItem } from "./read";
import { hasNoReaders, readersText } from "./readers";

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
// It may be an item of the other area, which this one does not show. That is no secret to the owner.
const taken = { address: "Another item already uses this address." };
const imageIsPublic =
  "An image here is also used on the public site. Take it out there first, or add it again here as a new file.";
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
  area: Area,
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
  const now = await findItem(area, item.id);
  if (!now) return { reply: gone };
  return error ? elsewhere(now.version) : { item: now };
}

async function save(area: Area, request: Extract<Command, { do: "save" }>): Promise<Reply> {
  const item = await findItem(area, request.id);
  if (!item) return gone;
  const checked = checkDraft(request.item, { kind: item.kind, complete: false });
  if ("problems" in checked) return { result: "problems", problems: checked.problems };
  const stored = await store(area, item, request.opened, checked.draft);
  if ("reply" in stored) return stored.reply;
  return {
    result: "done",
    message: `Draft saved. ${areas[area].readers} do not see it until you publish.`,
    version: stored.item.version,
    state: stored.item.state,
  };
}

/** `from` is the date, when it is still to come. */
function publishedMessage(area: Area, { readers }: StoredItem, from: string | null): string {
  if (area === "exclusive" && hasNoReaders(readers)) {
    return "Published, but nobody can read it yet. Choose who can, under “Who can read this”.";
  }
  const { readers: who } = areas[area];
  const when = from ? `${who} see it from ${from}, and not before.` : `${who} can see it now.`;
  return area === "public" ? `Published. ${when}` : `Published. ${when} ${readersText(readers)}.`;
}

async function publish(area: Area, request: Extract<Command, { do: "publish" }>): Promise<Reply> {
  const item = await findItem(area, request.id);
  if (!item) return gone;
  const checked = checkDraft(request.item, { kind: item.kind, complete: true });
  if ("problems" in checked) return { result: "problems", problems: checked.problems };
  const { draft } = checked;
  // The database would publish an article without its PDF, and say nothing.
  if (draft.fileId && !(await findPdf(item.id, draft.fileId))) {
    return { result: "problems", problems: pdfGone };
  }
  const stored = await store(area, item, request.opened, draft);
  if ("reply" in stored) return stored.reply;

  const { version } = stored.item;
  const notPublished = (reason: string): Reply => ({
    result: "failed",
    message: `Your draft is saved, but it was not published. ${reason}`,
    version,
  });
  if (area === "public") {
    const problem = await exclusiveImageProblem(imagesOf(draft).map(({ mediaId }) => mediaId));
    if (problem) return notPublished(problem);
  }
  const { error } = await (await userClient()).rpc("publish_publication", {
    target_publication: item.id,
    opened_revision: version.id,
  });
  if (error?.code === codes.savedElsewhere) {
    const now = await findItem(area, item.id);
    return now ? { result: "saved-elsewhere", version: now.version } : gone;
  }
  if (error?.code === sharedImageCode) {
    return notPublished(area === "public" ? exclusiveImageMessage([]) : imageIsPublic);
  }
  if (error) {
    failed("Publishing an item", error);
    return notPublished("Try again.");
  }
  const isLater = draft.date > dayInKathmandu();
  return {
    result: "done",
    message: await logged(
      "research.published",
      stored.item,
      publishedMessage(area, stored.item, isLater ? formatFullDate(draft.date) : null),
    ),
    version,
    state: isLater ? "scheduled" : "live",
  };
}

async function restore(area: Area, request: Extract<Command, { do: "restore" }>): Promise<Reply> {
  const item = await findItem(area, request.id);
  const old = item && (await findVersion(item.id, request.from));
  if (!item || !old) return gone;
  const checked = checkDraft(readStored(old.content), { kind: item.kind, complete: false });
  if ("problems" in checked || hasDamagedText(old.content)) {
    return { result: "failed", message: "This version is damaged and cannot be restored." };
  }
  const stored = await store(area, item, request.opened, checked.draft);
  if ("reply" in stored) return stored.reply;
  return {
    result: "done",
    message: `The version of ${old.savedAt} is now the newest draft. ${areas[area].readers} do not see it until you publish.`,
    version: stored.item.version,
    state: stored.item.state,
  };
}

async function add(area: Area, { kind, title, address }: Extract<Command, { do: "add" }>): Promise<Reply> {
  const problem = addressProblem(address);
  if (problem) return { result: "problems", problems: { address: problem } };
  const { data, error } = await (await userClient()).rpc("create_publication", {
    new_kind: kind,
    // Said here on purpose, and not left to the default of the database. An
    // exclusive item begins with nobody who may read it.
    new_visibility: area === "public" ? "public" : "selected",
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

async function unpublish(area: Area, { id }: { id: string }): Promise<Reply> {
  const item = await findItem(area, id);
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
      areas[area].takenOff,
    ),
    state: "draft",
  };
}

async function move(area: Area, { id, address, confirmed }: Extract<Command, { do: "move" }>): Promise<Reply> {
  const problem = addressProblem(address);
  if (problem) return { result: "problems", problems: { address: problem } };
  const item = await findItem(area, id);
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
      `The address is now ${readingPath(area, item.kind, address)}.`,
    ),
  };
}

const placeText = ({ place, title }: { place: string; title: string }) =>
  place === "research" ? `the item “${title}”` : place === "page" ? `the page “${title}”` : "the settings of the site";

/** To the other side, as a draft without readers. The owner publishes it there again. */
async function switchSide(
  area: Area,
  { id, confirmed }: Extract<Command, { do: "switch" }>,
): Promise<Reply> {
  const item = await findItem(area, id);
  if (!item) return gone;
  if (!confirmed) {
    return { result: "problems", problems: { confirmed: "Tick this box to move the item." } };
  }
  const { move: texts } = areas[area];
  // An image of a page that was changed long ago may still have a public copy.
  if (texts.to === "exclusive") await removeUnusedCopies();
  const { data, error } = await (await userClient()).rpc("move_publication", {
    target_publication: id,
    to_public: texts.to === "public",
  });
  if (error) return failed("Moving an item", error);
  if (data.some(({ place }) => place === "public copy")) {
    return {
      result: "failed",
      message: "Nothing was changed. An image of this item is still public, and could not be taken back. Try again.",
    };
  }
  if (data.length > 0) {
    return {
      result: "failed",
      message: `Nothing was changed. An image of this item, or of an older version of it, is also used in ${data.map(placeText).join(", ")}. ${
        texts.to === "public"
          ? "An image of exclusive research cannot be public. Add it there again as a new file, or make a new item without it."
          : "Take the image out there and publish that first."
      }`,
    };
  }
  return {
    result: "done",
    message: await logged(
      texts.to === "public" ? "research.made-public" : "research.made-exclusive",
      item,
      texts.done,
    ),
    state: "draft",
  };
}

/** Works at once, and is not part of the draft. */
async function setReaders(
  area: Area,
  { id, opened, readers }: Extract<Command, { do: "readers" }>,
): Promise<Reply> {
  const item = await findItem(area, id);
  // The database refuses a public item too.
  if (!item || area !== "exclusive") return gone;
  const { error } = await (await userClient()).rpc("set_publication_readers", {
    target_publication: id,
    opened_everyone: opened.everyone,
    opened_investors: opened.investors,
    new_everyone: readers.everyone,
    new_investors: readers.everyone ? [] : readers.investors,
  });
  if (error?.code === codes.savedElsewhere) {
    return {
      result: "failed",
      message:
        "Nothing was changed. Who can read this was changed somewhere else, or an account was deleted. Load this page again, then choose again.",
    };
  }
  if (error) return failed("Changing who can read an item", error);
  const isLive = item.state !== "draft";
  return {
    result: "done",
    message: await logged(
      "research.readers-changed",
      item,
      `Saved. ${readersText(readers)}${isLive || hasNoReaders(readers) ? "" : ", once you publish it"}.`,
    ),
  };
}

const sameWords = (text: string) => text.trim().replace(/\s+/g, " ");

async function remove(area: Area, { id, title }: { id: string; title: string }): Promise<Reply> {
  const item = await findItem(area, id);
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

export async function runCommand(area: Area, request: Command): Promise<Reply> {
  try {
    switch (request.do) {
      case "add":
        return await add(area, request);
      case "save":
        return await save(area, request);
      case "publish":
        return await publish(area, request);
      case "unpublish":
        return await unpublish(area, request);
      case "readers":
        return await setReaders(area, request);
      case "switch":
        return await switchSide(area, request);
      case "move":
        return await move(area, request);
      case "delete":
        return await remove(area, request);
      case "restore":
        return await restore(area, request);
    }
  } catch (error) {
    console.error("A research request failed:", safeReason(error));
    return notDone;
  }
}
