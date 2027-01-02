import { mapFrameAddress } from "./map-link";
import type { Setting } from "./schema";

/** Pages that the footer links to while they are on the site. */
export const legalPages = ["disclaimer", "privacy"] as const;

/** What the public pages show about the company, from the owner's settings. */
export type SiteDetails = {
  company: Setting<"company">;
  social: Setting<"social">;
  footer: Setting<"footer">;
  /** The owner's own logo. Null means the one that is built in. */
  logo: { src: string; width: number; height: number } | null;
  /** The pages about terms that are on the site now. */
  legal: { label: string; href: string }[];
  /** True on public pages, which may show the map of the office. */
  withMap?: boolean;
};

export const phoneLink = (phone: string) => `tel:${phone.replace(/[^\d+]/g, "")}`;

/** The owner's own link, or a search for the address. */
export const mapAddress = ({ mapLink, address }: Setting<"company">) =>
  mapLink ||
  `https://www.google.com/maps/search/?${new URLSearchParams({ api: "1", query: address })}`;

/** The same place, for the map in the page. */
export const mapInPage = ({ mapPlace, address }: Setting<"company">) => mapFrameAddress(mapPlace || address);
