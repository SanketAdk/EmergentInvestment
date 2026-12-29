import Link from "next/link";
import { menuMark } from "@/lib/menu/live";
import { loginOnly, type Menu } from "@/lib/menu/resolve";
import { menuMarkName } from "@/lib/pages/commands";
import type { SiteDetails } from "@/lib/settings/details";
import { builtInDetails } from "@/lib/settings/live";
import { SiteLogo } from "./logo";
import { MainMenu } from "./main-menu";

type Props = { menu?: Menu; details?: SiteDetails };

/** Without a menu it needs no database, and shows the logo and the login only. */
export function SiteHeader({ menu = loginOnly, details = builtInDetails }: Props) {
  return (
    <header
      className="theme-light border-b border-line"
      {...{ [menuMarkName]: menuMark(menu, details) }}
    >
      <div className="relative mx-auto flex max-w-page items-center justify-between gap-x-8 px-gutter py-5 lg:gap-x-16">
        <Link href="/" aria-label="Emergent Investment, home" className="shrink-0">
          <SiteLogo logo={details.logo} />
        </Link>
        <MainMenu {...menu} />
      </div>
    </header>
  );
}
