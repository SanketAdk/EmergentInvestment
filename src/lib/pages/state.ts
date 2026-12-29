/** Where a page stands, for the owner. */
export type PageState = "draft" | "live" | "changed" | "hidden";

export const stateLabels: Record<PageState, string> = {
  draft: "Draft, not on the site",
  live: "Live",
  changed: "Live, with changes not published yet",
  hidden: "Hidden from visitors",
};

export function pageState(page: {
  status: string;
  hidden: boolean;
  /** Whether the latest saved version is the published one. */
  latestIsPublished: boolean;
}): PageState {
  if (page.status !== "published") return "draft";
  if (page.hidden) return "hidden";
  return page.latestIsPublished ? "live" : "changed";
}
