import { buttonStyle } from "@/components/button";
import { SiteLink } from "@/components/site-link";
import type { DisplayProps } from "../display";
import { SectionHeading } from "../section-heading";

export function CallToActionDisplay({ section, headingId }: DisplayProps<"call-to-action">) {
  const { heading, intro, buttonLabel, buttonLink } = section.content;
  return (
    <div
      className={
        section.arrangement === "centre"
          ? "flex flex-col items-center gap-10 text-center"
          : "flex flex-col items-start gap-10 md:flex-row md:items-end md:justify-between"
      }
    >
      <div>
        {heading ? <SectionHeading id={headingId}>{heading}</SectionHeading> : null}
        {intro ? <p className="mt-6 max-w-text text-lead whitespace-pre-line">{intro}</p> : null}
      </div>
      {buttonLabel && buttonLink ? (
        <SiteLink href={buttonLink} className={`shrink-0 ${buttonStyle("solid")}`}>
          {buttonLabel}
        </SiteLink>
      ) : null}
    </div>
  );
}
