/** Where an item stands, for the owner. */
export type ItemState = "draft" | "scheduled" | "scheduled-changed" | "live" | "changed";

export const stateLabels: Record<ItemState, string> = {
  draft: "Draft, not on the site",
  scheduled: "Published, but hidden until its date",
  "scheduled-changed": "Published, but hidden until its date, with changes not published yet",
  live: "Live",
  changed: "Live, with changes not published yet",
};

export function itemState(
  item: { status: string; published_at: string | null },
  /** Whether the latest saved version is the published one. */
  latestIsPublished: boolean,
  now = new Date(),
): ItemState {
  if (item.status !== "published" || !item.published_at) return "draft";
  if (new Date(item.published_at) > now) {
    return latestIsPublished ? "scheduled" : "scheduled-changed";
  }
  return latestIsPublished ? "live" : "changed";
}
