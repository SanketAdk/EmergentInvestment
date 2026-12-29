import type { ReactNode } from "react";

type Props = { title: string; children?: ReactNode };

/** The one h1 on a page, with an optional opening paragraph. */
export function PageHeading({ title, children }: Props) {
  return (
    <header>
      <h1 className="max-w-(--heading-width) text-display font-extrabold tracking-tight wrap-break-word">
        {title}
      </h1>
      {children ? (
        <div className="mt-8 max-w-text text-lead">{children}</div>
      ) : null}
    </header>
  );
}
