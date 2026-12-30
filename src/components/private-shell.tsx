import Link from "next/link";
import type { ReactNode } from "react";
import { LogOutButton } from "./auth/log-out-button";
import { Logo } from "./logo";
import { SiteShell } from "./site-shell";

type Props = {
  /** Shown beside the logo, so people know which area this is. */
  area: string;
  menu?: readonly { label: string; href: string }[];
  /** The menu item that is open: its address. */
  current?: string;
  /** The login to show after logging out. Without it there is no button. */
  logOutTo?: "/login" | "/admin" | "/investors";
  children: ReactNode;
};

/** The frame of the portal and of both staff areas. */
export function PrivateShell({ area, menu = [], current, logOutTo, children }: Props) {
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
                    aria-current={href === current ? "true" : undefined}
                    className={`inline-flex min-h-11 items-center border-b-4 text-small font-bold underline-offset-4 hover:underline ${
                      href === current ? "border-ink" : "border-transparent"
                    }`}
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
      <div className="compact mx-auto max-w-page px-gutter py-section text-body">{children}</div>
    </SiteShell>
  );
}

export const portalMenu = [
  { label: "Library", href: "/portal" },
  { label: "Your account", href: "/portal/account" },
] as const;

/** What the superadmin and the owner see. Everybody else gets "not found" there. */
const managerMenu = [
  { label: "Staff", href: "/admin/staff" },
  { label: "Dashboard", href: "/admin/dashboard" },
] as const;

export const staffMenu = (isManager: boolean) => [
  { label: "Website", href: "/admin" },
  { label: "Investors", href: "/investors" },
  ...(isManager ? managerMenu : []),
  { label: "Your account", href: "/admin/account" },
];
