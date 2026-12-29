import { LatestList } from "@/components/latest-list";
import { TextLink } from "@/components/text-link";
import { type ItemKind, kinds } from "@/lib/research/kinds";
import type { DisplayProps } from "../display";
import { SectionHeading } from "../section-heading";

type Props = DisplayProps<"featured-research"> | DisplayProps<"featured-documents">;

export function FeaturedDisplay({ section, headingId }: Props) {
  const { heading, intro, count } = section.content;
  const kind: ItemKind = section.type === "featured-research" ? "article" : "document";
  return (
    <div
      className={
        section.arrangement === "beside" ? "grid gap-10 lg:grid-cols-[1fr_2fr] lg:gap-16" : "space-y-12"
      }
    >
      <div>
        {heading ? <SectionHeading id={headingId}>{heading}</SectionHeading> : null}
        {intro ? <p className="mt-6 max-w-text whitespace-pre-line">{intro}</p> : null}
        <p className="mt-6">
          <TextLink href={kinds[kind].list} className="font-bold">
            {kinds[kind].all}
          </TextLink>
        </p>
      </div>
      <LatestList kind={kind} count={Number(count)} underHeading={heading !== ""} />
    </div>
  );
}
