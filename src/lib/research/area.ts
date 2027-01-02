import type { StaffArea } from "@/lib/auth/types";
import { type ItemKind, itemPath } from "./kinds";
import { type ItemState, stateLabels } from "./state";

/*
 * Research is edited in two places with the same screens. Each one lists, opens
 * and changes only its own kind of items, which the server checks every time.
 */

type AreaTexts = {
  /** Where its screens and its request handlers are. */
  home: string;
  owner: StaffArea;
  /** The name of the part of the site, beside the logo. */
  shell: string;
  title: string;
  intro: string;
  newIntro: string;
  /** Who sees what is published, at the start of a sentence. */
  readers: "Visitors" | "Investors";
  takeOff: string;
  takeOffQuestion: string;
  takenOff: string;
  draft: string;
  /** Moving an item to the other area. */
  move: { to: "public" | "exclusive"; action: string; warning: string; confirm: string; done: string };
  /** Exactly the items that belong here. */
  visibility: readonly string[];
};

export const areas = {
  public: {
    home: "/admin/research",
    owner: "/admin",
    shell: "Site management",
    title: "Public research",
    intro: "Everyone can read what you publish here.",
    newIntro: "It is for everyone to read, once you publish it.",
    readers: "Visitors",
    takeOff: "Take off the site",
    takeOffQuestion: "Take this item off the site? Visitors will get “Page not found”.",
    takenOff: "Taken off the site. It is kept here as a draft.",
    draft: stateLabels.draft,
    move: {
      to: "exclusive",
      action: "Make exclusive",
      warning:
        "The item goes off the site at once, and so do its files. Nobody can read it, not even your investors, until you choose who may read it and publish it again. Copies that someone already downloaded, and copies kept by search engines and other sites, cannot be called back. A file link opened just before works for up to one more minute. Its PDF then needs a password, and may have at most 20 MB.",
      confirm: "I understand that copies already made of this item cannot be called back",
      done: "It is exclusive now, as a draft that nobody can read. Choose who may read it, then publish it again.",
    },
    visibility: ["public"],
  },
  exclusive: {
    home: "/investors/research",
    owner: "/investors",
    shell: "Investor management",
    title: "Exclusive research",
    intro: "Only the investors you choose can read what you publish here, after they log in.",
    newIntro: "Nobody can read it until you publish it and choose who may read it.",
    readers: "Investors",
    takeOff: "Take out of the portal",
    takeOffQuestion: "Take this item out of the portal? No investor will be able to open it.",
    takenOff: "Taken out of the portal. It is kept here as a draft.",
    draft: "Draft, not in the portal",
    move: {
      to: "public",
      action: "Make public",
      warning:
        "Once you publish it again, everyone in the world can read this item and download its files, and that cannot be undone. The investors you chose lose their access now. Its PDF loses its password: everyone gets the original, without a name on it. Read the whole item first, with its images, its PDF and any Nepali text.",
      confirm: "I have checked it, and everyone may read this item",
      done: "It is with the public research now, as a draft. Investors cannot read it any more. Nobody sees it until you publish it.",
    },
    visibility: ["investors", "selected"],
  },
} as const satisfies Record<string, AreaTexts>;

export type Area = keyof typeof areas;

export const commandAddress = (area: Area) => `${areas[area].home}/request`;
export const uploadAddress = (area: Area) => `${areas[area].home}/upload`;

/** Where readers find an item. */
export const readingPath = (area: Area, kind: ItemKind, slug: string) =>
  area === "public" ? itemPath(kind, slug) : portalPath(slug);

export const portalPath = (slug: string) => `/portal/research/${slug}`;

export const stateLabel = (area: Area, state: ItemState) =>
  state === "draft" ? areas[area].draft : stateLabels[state];
