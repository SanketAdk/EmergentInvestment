import Link from "next/link";
import type { ReactNode } from "react";
import { PageHeading } from "@/components/page-heading";
import { StaffShell } from "@/components/staff-shell";

const parts = [
  { href: "/admin/dashboard", label: "Traffic" },
  { href: "/admin/dashboard/logins", label: "Logins" },
  { href: "/admin/dashboard/activity", label: "Activity" },
] as const;

type Props = {
  current: (typeof parts)[number]["href"];
  title: string;
  about: ReactNode;
  children: ReactNode;
};

/** The frame of the three parts. Each page itself calls requireManager(). */
export function DashboardShell({ current, title, about, children }: Props) {
  return (
    <StaffShell area="Dashboard" current="/admin/dashboard" logOutTo="/admin">
      <nav aria-label="Parts of the dashboard">
        <ul className="flex flex-wrap gap-x-6">
          {parts.map(({ href, label }) => (
            <li key={href}>
              <Link
                href={href}
                aria-current={href === current ? "page" : undefined}
                className={`inline-flex min-h-11 items-center border-b-4 font-bold underline-offset-4 hover:underline ${
                  href === current ? "border-ink" : "border-transparent"
                }`}
              >
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <div className="mt-8">
        <PageHeading title={title}>
          <p>{about}</p>
        </PageHeading>
      </div>
      {children}
    </StaffShell>
  );
}
