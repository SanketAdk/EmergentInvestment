import { FileText } from "lucide-react";

type Props = {
  href: string;
  title: string;
  /** What a reader has to know before they open the file. */
  note?: string;
};

/** Downloads the file, so it is a plain link: Next.js must not fetch it early. */
export function PdfLink({ href, title, note }: Props) {
  const link = (
    <a
      href={href}
      className="inline-flex items-center gap-2 py-1 font-bold underline decoration-2 underline-offset-4 hover:decoration-4"
    >
      <FileText aria-hidden="true" className="size-5 shrink-0" />
      <span>
        Download PDF
        <span className="sr-only">: {title}</span>
      </span>
    </a>
  );
  return note ? (
    <>
      {link}
      <span className="mt-1 block max-w-text text-small text-muted">{note}</span>
    </>
  ) : (
    link
  );
}
