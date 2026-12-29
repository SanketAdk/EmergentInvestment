import Link from "next/link";
import type { ReactNode } from "react";
import { LogOutButton } from "./auth/log-out-button";
import { Logo } from "./logo";
import { SiteShell } from "./site-shell";

type Props = {
  /** Shown beside the logo, so the owner knows which area this is. */
  area: string;
  menu?: readonly { label: string; href: string }[];
  /** The login to show after logging out. Without it there is no button. */
  logOutTo?: "/login" | "/admin" | "/investors";
  children: ReactNode;
};

/** The frame of the portal and of both owner areas. */
export function PrivateShell({ area, menu = [], logOutTo, children }: Props) {
  const header = (
    <header className="theme-light border-b border-line">
      <div className="mx-auto flex max-w-page flex-wrap items-center justify-between gap-x-8 gap-y-3 px-gutter py-5">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <Link href="/" aria-label="Emergent Investment, home">
            <Logo />
          </Link>
          <p className="text-small text-muted">{area}</p>
        </div>
        {menu.length > 0 || logOutTo ? (
          <nav aria-label={area}>
            <ul className="flex flex-wrap items-center gap-x-6">
              {menu.map(({ label, href }) => (
                <li key={href}>
                  <Link
                    href={href}
                    className="inline-flex min-h-11 items-center text-small font-bold underline-offset-4 hover:underline"
                  >
                    {label}
                  </Link>
                </li>
              ))}
              {logOutTo ? (
                <li>
                  <LogOutButton to={logOutTo} />
                </li>
              ) : null}
            </ul>
          </nav>
        ) : null}
      </div>
    </header>
  );
  return (
    <SiteShell header={header} footer={null}>
      <div className="mx-auto max-w-page px-gutter py-section">{children}</div>
    </SiteShell>
  );
}

export const portalMenu = [
  { label: "Library", href: "/portal" },
  { label: "Your account", href: "/portal/account" },
] as const;

export const ownerMenu = [
  { label: "Site", href: "/admin" },
  { label: "Investors", href: "/investors" },
  { label: "Your account", href: "/admin/account" },
] as const;
