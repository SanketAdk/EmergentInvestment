import type { ReactNode } from "react";
import { FullLoad } from "./full-load";
import { SiteFooter } from "./site-footer";
import { SiteHeader } from "./site-header";

type Props = { header?: ReactNode; footer?: ReactNode; children: ReactNode };

/** Header, main content and footer, with a skip link for keyboard users. */
export function SiteShell({
  header = <SiteHeader />,
  footer = <SiteFooter />,
  children,
}: Props) {
  return (
    <>
      <a
        href="#main"
        className="theme-dark sr-only font-bold focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-10 focus:px-5 focus:py-3 focus-visible:outline-control"
      >
        Skip to content
      </a>
      {header}
      <main id="main" tabIndex={-1} className="flex-1">
        {children}
      </main>
      {footer}
      <FullLoad />
    </>
  );
}
