import type { DisplayProps } from "../display";
import { SectionHeading } from "../section-heading";

const columns = { one: "max-w-text", two: "md:grid-cols-2", three: "md:grid-cols-2 lg:grid-cols-3" };

export function PrinciplesDisplay({ section, headingId }: DisplayProps<"principles">) {
  const { heading, items } = section.content;
  const Title = heading ? "h3" : "h2";
  return (
    <>
      {heading ? <SectionHeading id={headingId}>{heading}</SectionHeading> : null}
      {items.length > 0 ? (
        <ul className={`grid gap-x-12 gap-y-10 ${heading ? "mt-12" : ""} ${columns[section.arrangement]}`}>
          {items.map(({ title, text }, index) => (
            // Two may be the same, and the order never changes on the page.
            <li key={index} className="border-t-2 border-ink pt-5">
              <Title className="text-title font-bold wrap-break-word">{title}</Title>
              {text ? <p className="mt-3 max-w-text wrap-break-word whitespace-pre-line">{text}</p> : null}
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
}
