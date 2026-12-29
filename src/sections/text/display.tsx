import { RichText } from "@/components/rich-text";
import type { DisplayProps } from "../display";
import { SectionHeading } from "../section-heading";

const frames = {
  above: { outer: "space-y-8", body: "max-w-text" },
  beside: { outer: "grid gap-8 md:grid-cols-2 md:gap-16", body: "max-w-text min-w-0 md:col-start-2" },
  wide: { outer: "space-y-8", body: "" },
} as const;

export function TextDisplay({ section, images, headingId }: DisplayProps<"text">) {
  const { heading, body } = section.content;
  const frame = frames[section.arrangement];
  return (
    <div className={frame.outer}>
      {heading ? <SectionHeading id={headingId}>{heading}</SectionHeading> : null}
      {body.content.length > 0 ? (
        <div className={frame.body}>
          <RichText doc={body} images={images} underHeading={heading !== ""} />
        </div>
      ) : null}
    </div>
  );
}
