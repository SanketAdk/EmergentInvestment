import type { ComponentType } from "react";
import type { ImageSources } from "@/components/content-image";
import { PageHeading } from "@/components/page-heading";
import type { SiteDetails } from "@/lib/settings/details";
import { CallToActionDisplay } from "./call-to-action/display";
import { ContactDisplay } from "./contact/display";
import { contactPlace } from "./contact/schema";
import { FeaturedDisplay } from "./featured/display";
import { HeroDisplay } from "./hero/display";
import { PrinciplesDisplay } from "./principles/display";
import type { Section, SectionOf, SectionType } from "./registry";
import { TextDisplay } from "./text/display";
import { TextImageDisplay } from "./text-image/display";

export type DisplayProps<Type extends SectionType> = {
  section: SectionOf<Type>;
  images: ImageSources;
  headingId: string;
  /** True for the one large heading that is the h1 of the page. */
  isPageHeading: boolean;
  /** The company, from the settings of the site. */
  details: SiteDetails;
};

const displays: { [Type in SectionType]: ComponentType<DisplayProps<Type>> } = {
  hero: HeroDisplay,
  text: TextDisplay,
  "text-image": TextImageDisplay,
  principles: PrinciplesDisplay,
  "featured-research": FeaturedDisplay,
  "featured-documents": FeaturedDisplay,
  "call-to-action": CallToActionDisplay,
  contact: ContactDisplay,
};

type Props = { title: string; sections: readonly Section[]; images: ImageSources; details: SiteDetails };

/** A whole page: the public site and the owner's preview both use this. */
export function PageSections({ title, sections, images, details }: Props) {
  const shown = sections.filter(({ hidden }) => !hidden);
  // Every page has exactly one h1: its first large heading, or else its title.
  const first = shown.find((section) => section.type === "hero" && section.content.heading !== "");
  const firstContact = shown.find((section) => section.type === "contact");
  return (
    <>
      {first ? null : (
        <div className="mx-auto max-w-page px-gutter pt-section">
          <PageHeading title={title} />
        </div>
      )}
      {shown.map((section) => {
        const Display = displays[section.type] as unknown as ComponentType<DisplayProps<SectionType>>;
        const headingId = `heading-${section.id}`;
        return (
          <section
            key={section.id}
            id={section === firstContact ? contactPlace : undefined}
            aria-labelledby={section.content.heading ? headingId : undefined}
            className={section.theme === "dark" ? "theme-dark" : "theme-light"}
          >
            <div className="mx-auto max-w-page px-gutter py-section">
              <Display
                section={section}
                images={images}
                headingId={headingId}
                isPageHeading={section === first}
                details={details}
              />
            </div>
          </section>
        );
      })}
    </>
  );
}
