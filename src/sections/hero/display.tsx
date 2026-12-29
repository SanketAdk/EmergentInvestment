import { buttonStyle } from "@/components/button";
import { SiteLink } from "@/components/site-link";
import type { DisplayProps } from "../display";

export function HeroDisplay({ section, headingId, isPageHeading }: DisplayProps<"hero">) {
  const { heading, intro, buttonLabel, buttonLink } = section.content;
  const Heading = isPageHeading ? "h1" : "h2";
  const centre = section.arrangement === "centre";
  return (
    <div className={centre ? "flex flex-col items-center text-center" : ""}>
      {heading ? (
        <Heading
          id={headingId}
          className="max-w-[18ch] text-display font-extrabold tracking-tight wrap-break-word"
        >
          {heading}
        </Heading>
      ) : null}
      {intro ? <p className="mt-8 max-w-text text-lead whitespace-pre-line">{intro}</p> : null}
      {buttonLabel && buttonLink ? (
        <SiteLink href={buttonLink} className={`mt-10 ${buttonStyle("solid")}`}>
          {buttonLabel}
        </SiteLink>
      ) : null}
    </div>
  );
}
