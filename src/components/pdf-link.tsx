import { FileText } from "lucide-react";

type Props = { href: string; title: string };

/** Downloads the file, so it is a plain link: Next.js must not fetch it early. */
export function PdfLink({ href, title }: Props) {
  return (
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
}
