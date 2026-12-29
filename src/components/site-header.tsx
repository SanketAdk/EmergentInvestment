import Link from "next/link";
import { menuMark, readMenu } from "@/lib/menu/live";
import { loginOnly, type Menu } from "@/lib/menu/resolve";
import { menuMarkName } from "@/lib/pages/commands";
import { Logo } from "./logo";
import { MainMenu } from "./main-menu";

/** Without a menu it needs no database, and shows the logo and the login only. */
export function SiteHeader({ menu = loginOnly }: { menu?: Menu }) {
  return (
    <header className="theme-light border-b border-line" {...{ [menuMarkName]: menuMark(menu) }}>
      <div className="relative mx-auto flex max-w-page items-center justify-between gap-x-8 px-gutter py-5 lg:gap-x-16">
        <Link href="/" aria-label="Emergent Investment, home" className="shrink-0">
          <Logo />
        </Link>
        <MainMenu {...menu} />
      </div>
    </header>
  );
}

/** With the menu that the owner made. It throws when that cannot be read. */
export async function LiveHeader() {
  return <SiteHeader menu={await readMenu()} />;
}

/** For a page that must open even when the menu cannot be read. */
export async function LiveHeaderOrLogin() {
  const menu = await readMenu().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : "The menu could not be read.");
    return loginOnly;
  });
  return <SiteHeader menu={menu} />;
}
