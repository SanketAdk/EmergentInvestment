import type { OwnerArea } from "@/lib/auth/types";
import { type ItemKind, itemPath } from "./kinds";
import { type ItemState, stateLabels } from "./state";

/*
 * Research is edited in two places with the same screens. Each one lists, opens
 * and changes only its own kind of items, which the server checks every time.
 */

type AreaTexts = {
  /** Where its screens and its request handlers are. */
  home: string;
  owner: OwnerArea;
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
