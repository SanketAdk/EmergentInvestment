import { Fragment, type ReactNode } from "react";
import type { Block, Inline, Mark, RichTextDoc } from "@/lib/rich-text/schema";
import { ContentImage, type ImageSources } from "./content-image";
import { SiteLink } from "./site-link";

/*
 * Draws checked rich text as React elements, one known kind at a time. There is
 * no HTML string anywhere, so text can never turn into a tag or a script.
 */

type Props = {
  doc: RichTextDoc;
  images: ImageSources;
  /** Under a section heading, headings in the text go one level down. */
  underHeading?: boolean;
};

type Context = { images: ImageSources; shift: 0 | 1 };

export function RichText({ doc, images, underHeading = false }: Props) {
  return (
    <div className="space-y-5 wrap-break-word">
      <Blocks list={doc.content} images={images} shift={underHeading ? 1 : 0} />
    </div>
  );
}

function Blocks({ list, ...context }: { list: readonly Block[] } & Context) {
  return list.map((block, index) => <OneBlock key={index} block={block} {...context} />);
}

function OneBlock({ block, ...context }: { block: Block } & Context): ReactNode {
  switch (block.type) {
    case "paragraph":
      return (
        <p>
          <Words list={block.content} />
        </p>
      );
    case "heading": {
      const level = block.attrs.level + context.shift;
      const Tag = level === 2 ? "h2" : level === 3 ? "h3" : "h4";
      const size = block.attrs.level === 2 ? "pt-4 text-title" : "pt-2 text-lead";
      return (
        <Tag className={`${size} font-bold`}>
          <Words list={block.content} />
        </Tag>
      );
    }
    case "bulletList":
    case "orderedList": {
      const items = block.content.map((item, index) => (
        <li key={index} className="space-y-2 pl-1">
          <Blocks list={item.content} {...context} />
        </li>
      ));
      return block.type === "bulletList" ? (
        <ul className="list-disc space-y-2 pl-6">{items}</ul>
      ) : (
        <ol start={block.attrs?.start} className="list-decimal space-y-2 pl-8">
          {items}
        </ol>
      );
    }
    case "blockquote":
      return (
        <blockquote className="space-y-3 border-l-4 border-ink pl-6">
          <Blocks list={block.content} {...context} />
        </blockquote>
      );
    case "table":
      return (
        // A wide table scrolls by itself. The keyboard must be able to reach it.
        <div role="region" aria-label="Table" tabIndex={0} className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <tbody>
              {block.content.map((row, rowIndex) => (
                <tr key={rowIndex}>
                  {row.content.map((cell, cellIndex) => {
                    const Tag = cell.type === "tableHeader" ? "th" : "td";
                    return (
                      <Tag
                        key={cellIndex}
                        colSpan={cell.attrs?.colspan}
                        rowSpan={cell.attrs?.rowspan}
                        className="border border-control px-4 py-3 align-top"
                      >
                        <Blocks list={cell.content} {...context} />
                      </Tag>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case "image":
      return <ContentImage image={block.attrs} sources={context.images} />;
  }
}

function Words({ list = [] }: { list?: readonly Inline[] }) {
  return list.map((part, index) =>
    part.type === "hardBreak" ? (
      <br key={index} />
    ) : (
      <Fragment key={index}>{withMarks(part.text, part.marks)}</Fragment>
    ),
  );
}

function withMarks(text: string, marks: readonly Mark[] = []): ReactNode {
  return marks.reduce<ReactNode>((inside, mark) => {
    switch (mark.type) {
      case "bold":
        return <strong>{inside}</strong>;
      case "italic":
        return <em>{inside}</em>;
      case "link":
        return (
          <SiteLink
            href={mark.attrs.href}
            className="underline decoration-2 underline-offset-4 wrap-anywhere hover:decoration-4"
          >
            {inside}
          </SiteLink>
        );
    }
  }, text);
}
