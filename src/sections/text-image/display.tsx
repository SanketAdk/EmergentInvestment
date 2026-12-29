import { ContentImage } from "@/components/content-image";
import { RichText } from "@/components/rich-text";
import type { DisplayProps } from "../display";
import { SectionHeading } from "../section-heading";

export function TextImageDisplay({ section, images, headingId }: DisplayProps<"text-image">) {
  const { heading, body, image } = section.content;
  return (
    <div className="grid items-center gap-10 md:grid-cols-2 md:gap-16">
      <div className="max-w-text min-w-0 space-y-8">
        {heading ? <SectionHeading id={headingId}>{heading}</SectionHeading> : null}
        {body.content.length > 0 ? (
          <RichText doc={body} images={images} underHeading={heading !== ""} />
        ) : null}
      </div>
      {/* On a phone the image always comes after the text. */}
      {image ? (
        <div className={section.arrangement === "image-left" ? "md:order-first" : ""}>
          <ContentImage image={image} sources={images} />
        </div>
      ) : null}
    </div>
  );
}
