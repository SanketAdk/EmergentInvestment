import type { ReactNode } from "react";
import { readMenu } from "@/lib/menu/live";
import { loginOnly } from "@/lib/menu/resolve";
import { readDetails, readDetailsOrBuiltIn } from "@/lib/settings/live";
import { SiteFooter } from "./site-footer";
import { SiteHeader } from "./site-header";
import { SiteShell } from "./site-shell";

/** The public site, with the owner's menu, logo and footer. It throws when they cannot be read. */
export async function LiveShell({ children }: { children: ReactNode }) {
  const [menu, details] = await Promise.all([readMenu(), readDetails()]);
  return (
    <SiteShell
      header={<SiteHeader menu={menu} details={details} />}
      footer={<SiteFooter details={{ ...details, withMap: true }} />}
    >
      {children}
    </SiteShell>
  );
}

/** The same, for a page that must open even when they cannot be read. */
export async function LiveShellOrLogin({ children }: { children: ReactNode }) {
  const [menu, details] = await Promise.all([
    readMenu().catch((error: unknown) => {
      console.error(error instanceof Error ? error.message : "The menu could not be read.");
      return loginOnly;
    }),
    readDetailsOrBuiltIn(),
  ]);
  return (
    <SiteShell
      header={<SiteHeader menu={menu} details={details} />}
      footer={<SiteFooter details={details} />}
    >
      {children}
    </SiteShell>
  );
}
