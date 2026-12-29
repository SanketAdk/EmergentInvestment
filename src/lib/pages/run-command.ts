import "server-only";
import { isDeepStrictEqual } from "node:util";
import { logActivity, notLogged } from "@/lib/activity-log";
import type { Json } from "@/lib/database.types";
import { exclusiveImageMessage, exclusiveImageProblem, sharedImageCode } from "@/lib/images/exclusive-uses";
import { makePageImagesPublic, makePublic, removeUnusedCopies } from "@/lib/images/public-copies";
import { saveMenu } from "@/lib/menu/save";
import { legalPages } from "@/lib/settings/details";
import { safeReason } from "@/lib/supabase/safe-reason";
import { userClient } from "@/lib/supabase/user-client";
import { sectionImages } from "@/sections/registry";
import { addressProblem, homeSlug, pathOf } from "./address";
import type { Command, Expected, Reply } from "./commands";
import { checkDraft, type PageDraft, readStored } from "./draft";
import { findPage, findVersion, type StoredPage } from "./read";
import { expectedMenu, refresh, refreshAll } from "./refresh";

/*
 * Runs one request from the page screens, as the signed-in owner, so the
 * database applies its rules too. The caller has already been confirmed.
 */

const gone: Reply = { result: "failed", message: "This page no longer exists." };
const notDone = {
  result: "failed",
  message: "It did not finish. Check your connection and try again.",
} satisfies Reply;
const taken = { address: "Another page already uses this address." };

const imageMissing = "An image on this page no longer exists. Choose it again, or remove it.";
const imageMayBePublic =
  "An image of this page may be public already. Press “Refresh the site” in the list of pages to take it back.";

/**
 * Takes away the images that no page on the site shows now. Always finished
 * before the owner gets an answer, which says so if one is left.
 */
const imagesLeft = async () => !(await removeUnusedCopies());

// From the functions in the database.
const codes = { noSuchPage: "EI404", savedElsewhere: "EI409", taken: "23505" } as const;

const isOnSite = ({ state }: StoredPage) => state === "live" || state === "changed";

const isInFooter = (path: string) => legalPages.some((slug) => pathOf(slug) === path);
const isOnEveryPage = (page: StoredPage) => page.inMenu || isInFooter(pathOf(page.slug));

/**
 * Refreshes what a change to this page touches. Every public page shows the menu
 * and the footer, so a page that one of them links to is on all of them.
 */
function refreshFor(page: StoredPage, ...paths: string[]): void {
  for (const path of paths) refresh(path);
  if (isOnEveryPage(page) || paths.some(isInFooter)) refreshAll();
}

/** For the browser to check that the menu is right too. */
const menuFor = async (page: StoredPage) => (isOnEveryPage(page) ? [await expectedMenu()] : []);

async function logged(
  action: Parameters<typeof logActivity>[0],
  page: { id: string; title: string },
  message: string,
): Promise<string> {
  const ok = await logActivity(action, { id: page.id, label: page.title });
  return ok ? message : `${message} ${notLogged}`;
}

function failed(what: string, error: unknown): Reply {
  console.error(`${what} failed:`, safeReason(error));
  const code = (error as { code?: unknown }).code;
  return code === codes.noSuchPage ? gone : notDone;
}

/** Saves a new version, unless nothing changed. Answers with the page as it is then. */
async function store(
  page: StoredPage,
  opened: string,
  draft: PageDraft,
): Promise<{ page: StoredPage } | { reply: Reply }> {
  const elsewhere = (version: StoredPage["version"]) => ({
    reply: { result: "saved-elsewhere", version } as const,
  });
  if (page.version.id !== opened) return elsewhere(page.version);
  if (isDeepStrictEqual(page.content, draft)) return { page };

  const { error } = await (await userClient()).rpc("save_page_draft", {
    target_page: page.id,
    opened_revision: opened,
    new_content: draft as unknown as Json,
  });
  if (error && error.code !== codes.savedElsewhere) return { reply: failed("Saving a page", error) };
  const now = await findPage(page.id);
  if (!now) return { reply: gone };
  return error ? elsewhere(now.version) : { page: now };
}

async function save(request: Extract<Command, { do: "save" }>): Promise<Reply> {
  const checked = checkDraft(request.page, { complete: false });
  if ("problems" in checked) return { result: "problems", problems: checked.problems };
  const page = await findPage(request.id);
  if (!page) return gone;
  const stored = await store(page, request.opened, checked.draft);
  if ("reply" in stored) return stored.reply;
  return {
    result: "done",
    message: "Draft saved. Visitors do not see it until you publish.",
    version: stored.page.version,
    state: stored.page.state,
  };
}

async function publish(request: Extract<Command, { do: "publish" }>): Promise<Reply> {
  const checked = checkDraft(request.page, { complete: true });
  if ("problems" in checked) return { result: "problems", problems: checked.problems };
  const page = await findPage(request.id);
  if (!page) return gone;
  const stored = await store(page, request.opened, checked.draft);
  if ("reply" in stored) return stored.reply;

  const { version } = stored.page;
  const hidden = page.state === "hidden";
  const notPublished = async (reason: string): Promise<Reply> => {
    const more = (await imagesLeft()) ? ` ${imageMayBePublic}` : "";
    return {
      result: "failed",
      message: `Your draft is saved, but it was not published. ${reason}${more}`,
      version,
    };
  };
  // Hidden sections too: they are on the page, and may be shown later.
  const problem = await exclusiveImageProblem(checked.draft.sections.flatMap(sectionImages));
  if (problem) return notPublished(problem);
  // Before the page changes, so that it never shows an image that is not there.
  // A hidden page gets them when it is shown again.
  const images = hidden ? "done" : await makePublic(checked.draft.sections);
  if (images !== "done") {
    return notPublished(images === "missing" ? imageMissing : "Try again.");
  }

  const { error } = await (await userClient()).rpc("publish_page", {
    target_page: page.id,
    opened_revision: version.id,
  });
  if (error?.code === codes.savedElsewhere) {
    await removeUnusedCopies();
    const now = await findPage(page.id);
    return now ? { result: "saved-elsewhere", version: now.version } : gone;
  }
  if (error) {
    failed("Publishing a page", error);
    return notPublished(error.code === sharedImageCode ? exclusiveImageMessage([]) : "Try again.");
  }
  refreshFor(page, pathOf(page.slug));

  // It is published now, whatever happens below.
  const now = await findPage(page.id).catch(() => null);
  return {
    result: "done",
    message: await logged(
      "page.published",
      stored.page,
      hidden
        ? "Published, but this page is hidden, so visitors cannot see it. Show it in the list of pages."
        : "Published.",
    ),
    imagesLeft: await imagesLeft(),
    version,
    state: hidden ? "hidden" : "live",
    expected:
      hidden || !now
        ? []
        : [{ path: pathOf(now.slug), publishedAt: now.publishedAt }, ...(await menuFor(now))],
  };
}

async function restore(request: Extract<Command, { do: "restore" }>): Promise<Reply> {
  const page = await findPage(request.id);
  const old = page && (await findVersion(page.id, request.from));
  if (!page || !old) return gone;

  const { sections, ...rest } = readStored(old.content);
  const good = sections.flatMap((result) => ("section" in result ? [result.section] : []));
  const checked = checkDraft({ ...rest, sections: good }, { complete: false });
  if ("problems" in checked) {
    return { result: "failed", message: "This version is damaged and cannot be restored." };
  }
  const stored = await store(page, request.opened, checked.draft);
  if ("reply" in stored) return stored.reply;
  const left = sections.length - good.length;
  return {
    result: "done",
    message: [
      `The version of ${old.savedAt} is now the newest draft.`,
      left > 0 ? `${left} damaged ${left === 1 ? "section was" : "sections were"} left out.` : "",
      "Visitors do not see it until you publish.",
    ]
      .filter(Boolean)
      .join(" "),
    version: stored.page.version,
    state: stored.page.state,
  };
}

async function add(request: Extract<Command, { do: "add" }>): Promise<Reply> {
  const problem = addressProblem(request.address);
  if (problem) return { result: "problems", problems: { address: problem } };
  const { data, error } = await (await userClient()).rpc("create_page", {
    new_slug: request.address,
    new_title: request.title,
    show_in_menu: request.inMenu,
  });
  if (error?.code === codes.taken) return { result: "problems", problems: taken };
  if (error) return failed("Adding a page", error);
  const page = { id: data, title: request.title };
  return { result: "done", message: await logged("page.added", page, "Added."), id: data };
}

async function unpublish({ id }: { id: string }): Promise<Reply> {
  const page = await findPage(id);
  if (!page) return gone;
  if (page.slug === homeSlug) {
    return { result: "failed", message: "The home page must stay on the site." };
  }
  const client = await userClient();
  const { error } = await client.rpc("unpublish_page", { target_page: id });
  if (error) return failed("Taking a page off the site", error);
  refreshFor(page, pathOf(page.slug));
  // So that publishing it again shows it, and does not leave it hidden.
  if (page.state === "hidden") {
    const shown = await client.from("pages").update({ hidden: false }).eq("id", id);
    if (shown.error) failed("Clearing the hidden mark", shown.error);
  }
  return {
    result: "done",
    message: await logged(
      "page.unpublished",
      page,
      "Taken off the site. The page is kept here as a draft.",
    ),
    imagesLeft: await imagesLeft(),
    state: "draft",
    expected: [{ path: pathOf(page.slug), publishedAt: null }, ...(await menuFor(page))],
  };
}

async function hide({ id, hidden }: { id: string; hidden: boolean }): Promise<Reply> {
  const page = await findPage(id);
  if (!page) return gone;
  if (page.slug === homeSlug) {
    return { result: "failed", message: "The home page cannot be hidden." };
  }
  if (page.state === "draft") {
    return { result: "failed", message: "This page is a draft, so visitors do not see it." };
  }
  if (!hidden) {
    const images = await makePageImagesPublic(id);
    if (images !== "done") {
      const reason = images === "missing" ? imageMissing : notDone.message;
      const more = (await imagesLeft()) ? ` ${imageMayBePublic}` : "";
      return { result: "failed", message: `${reason}${more}` };
    }
  }
  const { data, error } = await (await userClient())
    .from("pages")
    .update({ hidden })
    .eq("id", id)
    .select("id");
  if (error?.code === sharedImageCode) {
    const more = (await imagesLeft()) ? ` ${imageMayBePublic}` : "";
    return { result: "failed", message: `${exclusiveImageMessage([])}${more}` };
  }
  if (error) return failed("Hiding or showing a page", error);
  if (data.length === 0) return gone;
  const path = pathOf(page.slug);
  refreshFor(page, path);
  return {
    result: "done",
    message: hidden
      ? await logged("page.hidden", page, `“${page.title}” is hidden from visitors.`)
      : await logged("page.shown", page, `Visitors can see “${page.title}” again.`),
    imagesLeft: hidden && (await imagesLeft()),
    expected: [{ path, publishedAt: hidden ? null : page.publishedAt }, ...(await menuFor(page))],
  };
}

async function move(request: Extract<Command, { do: "move" }>): Promise<Reply> {
  const { id, address, confirmed } = request;
  const problem = addressProblem(address);
  if (problem) return { result: "problems", problems: { address: problem } };
  const page = await findPage(id);
  if (!page) return gone;
  if (page.slug === homeSlug) {
    return { result: "failed", message: "The address of the home page cannot be changed." };
  }
  if (page.slug === address) {
    return { result: "problems", problems: { address: "This page already has this address." } };
  }
  if (page.state !== "draft" && !confirmed) {
    return {
      result: "problems",
      problems: { confirmed: "Tick this box to change the address of a page that is on the site." },
    };
  }
  const { data, error } = await (await userClient())
    .from("pages")
    .update({ slug: address })
    .eq("id", id)
    .select("id");
  if (error?.code === codes.taken) return { result: "problems", problems: taken };
  if (error) return failed("Changing an address", error);
  if (data.length === 0) return gone;

  const from = pathOf(page.slug);
  const to = pathOf(address);
  refreshFor(page, from, to);
  const expected: Expected[] = isOnSite(page)
    ? [
        { path: from, publishedAt: null },
        { path: to, publishedAt: page.publishedAt },
        ...(await menuFor(page)),
      ]
    : [];
  return {
    result: "done",
    message: await logged("page.address-changed", page, `The address is now ${to}.`),
    expected,
  };
}

async function setInMenu({ id, inMenu }: { id: string; inMenu: boolean }): Promise<Reply> {
  const page = await findPage(id);
  if (!page) return gone;
  if (page.slug === homeSlug) {
    return { result: "failed", message: "The logo already links to the home page." };
  }
  const { data, error } = await (await userClient())
    .from("pages")
    .update({ in_menu: inMenu })
    .eq("id", id)
    .select("id");
  if (error) return failed("Changing whether a page is in the menu", error);
  if (data.length === 0) return gone;
  const isSeen = isOnSite(page);
  if (isSeen) refreshAll();
  const later = page.state === "hidden" ? "when you show the page again" : "when you publish the page";
  return {
    result: "done",
    message: inMenu
      ? await logged(
          "page.added-to-menu",
          page,
          isSeen ? `“${page.title}” is in the menu.` : `The link appears in the menu ${later}.`,
        )
      : await logged("page.removed-from-menu", page, `“${page.title}” is not in the menu.`),
    expected: isSeen ? [await expectedMenu()] : [],
  };
}

const sameWords = (text: string) => text.trim().replace(/\s+/g, " ");

async function remove({ id, title }: { id: string; title: string }): Promise<Reply> {
  const page = await findPage(id);
  if (!page) return gone;
  if (page.slug === homeSlug) {
    return { result: "failed", message: "The home page cannot be deleted." };
  }
  if (sameWords(title) !== sameWords(page.title)) {
    return {
      result: "problems",
      problems: { title: "This is not the title of the page as shown above." },
    };
  }
  const { data, error } = await (await userClient())
    .from("pages")
    .delete()
    .eq("id", id)
    .select("id");
  if (error) return failed("Deleting a page", error);
  if (data.length === 0) return gone;
  const path = pathOf(page.slug);
  refreshFor(page, path);
  return {
    result: "done",
    message: await logged("page.deleted", page, `“${page.title}” is deleted.`),
    imagesLeft: await imagesLeft(),
    expected: isOnSite(page) ? [{ path, publishedAt: null }, ...(await menuFor(page))] : [],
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
      case "hide":
        return await hide(request);
      case "move":
        return await move(request);
      case "delete":
        return await remove(request);
      case "restore":
        return await restore(request);
      case "in-menu":
        return await setInMenu(request);
      case "menu":
        return await saveMenu(request);
      case "refresh":
        // Every public page, for when one of them did not refresh.
        refreshAll();
        return {
          result: "done",
          message: "The site is being refreshed.",
          imagesLeft: await imagesLeft(),
        };
    }
  } catch (error) {
    console.error("A page request failed:", safeReason(error));
    return notDone;
  }
}
