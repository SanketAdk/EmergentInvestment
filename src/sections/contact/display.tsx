import { ContactDetails } from "@/components/contact/contact-details";
import { ContactForm } from "@/components/contact/contact-form";
import { SocialLinks } from "@/components/contact/social-links";
import type { DisplayProps } from "../display";
import { SectionHeading } from "../section-heading";

export function ContactDisplay({ section, headingId, details }: DisplayProps<"contact">) {
  const { heading, intro } = section.content;
  return (
    <div
      className={
        section.arrangement === "form-right" ? "grid gap-14 lg:grid-cols-2 lg:gap-16" : "space-y-14"
      }
    >
      <div>
        {heading ? <SectionHeading id={headingId}>{heading}</SectionHeading> : null}
        {intro ? <p className="mt-6 max-w-text whitespace-pre-line">{intro}</p> : null}
        <div className="mt-10 space-y-8">
          <ContactDetails company={details.company} withMap={details.withMap} />
          <SocialLinks social={details.social} />
        </div>
      </div>
      <ContactForm />
    </div>
  );
}
