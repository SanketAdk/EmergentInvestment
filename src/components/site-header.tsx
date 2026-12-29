import Link from "next/link";
import { investorLogin, mainMenu } from "@/lib/site";
import { Logo } from "./logo";

const item =
  "inline-flex min-h-11 items-center text-small font-bold underline-offset-4 hover:underline";

export function SiteHeader() {
  return (
    <header className="theme-light border-b border-line">
      <div className="mx-auto flex max-w-page flex-wrap items-center justify-between gap-x-8 gap-y-3 px-gutter py-5">
        <Link href="/" aria-label="Emergent Investment, home">
          <Logo />
        </Link>
        <nav aria-label="Main">
          <ul className="flex flex-wrap items-center gap-x-6">
            {mainMenu.map(({ label, href }) => (
              <li key={href}>
                <Link href={href} className={item}>
                  {label}
                </Link>
              </li>
            ))}
            <li>
              <a href={investorLogin.href} className={item}>
                {investorLogin.label}
              </a>
            </li>
          </ul>
        </nav>
      </div>
    </header>
  );
}
