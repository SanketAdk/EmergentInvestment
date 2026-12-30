"use client";

import { Menu as MenuIcon } from "lucide-react";
import { usePathname } from "next/navigation";
import { type KeyboardEvent, useRef } from "react";
import type { Menu } from "@/lib/menu/resolve";
import { loginAddress } from "@/lib/site";
import { SiteLink } from "./site-link";

const item =
  "inline-flex min-h-11 items-center border-b-4 text-small font-bold wrap-anywhere underline-offset-4 lg:font-medium lg:tracking-wide hover:underline";

/**
 * In a row on a wide screen, wrapping when it is full. Behind a button on a
 * narrow one: <details> also works before, or without, JavaScript.
 */
export function MainMenu({ links, login }: Menu) {
  const pathname = usePathname();
  const details = useRef<HTMLDetailsElement>(null);

  const close = () => {
    if (details.current) details.current.open = false;
  };
  function onKeyDown(event: KeyboardEvent) {
    if (event.key !== "Escape" || !details.current?.open) return;
    close();
    details.current.querySelector("summary")?.focus();
  }

  const all = [...links, { label: login, href: loginAddress }];
  const list = all.map(({ label, href }, index) => (
    // Two links may have the same label or address. The order never changes on the screen.
    <li
      key={index}
      // The login stands a little apart: it is for investors only.
      className={`lg:max-w-56 ${links.length > 0 && index === all.length - 1 ? "max-lg:mt-2 max-lg:border-t max-lg:border-line max-lg:pt-2 lg:ml-2 lg:border-l lg:border-line lg:pl-8" : ""}`}
    >
      <SiteLink
        href={href}
        onClick={close}
        aria-current={href === pathname ? "page" : undefined}
        className={`${item} ${href === pathname ? "border-ink" : "border-transparent"}`}
      >
        {label}
      </SiteLink>
    </li>
  ));

  if (links.length === 0) {
    return (
      <nav aria-label="Main" className="min-w-0">
        <ul>{list}</ul>
      </nav>
    );
  }
  return (
    <>
      <nav aria-label="Main" className="hidden min-w-0 lg:block">
        <ul className="flex flex-wrap items-center justify-end gap-x-8 gap-y-1 xl:gap-x-12">{list}</ul>
      </nav>
      <nav aria-label="Main" className="lg:hidden">
        <details ref={details} onKeyDown={onKeyDown}>
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 border-2 border-ink px-4 text-small font-bold [&::-webkit-details-marker]:hidden">
            <MenuIcon aria-hidden="true" className="size-5" />
            Menu
          </summary>
          <ul className="absolute inset-x-0 top-full z-10 max-h-[75vh] overflow-y-auto border-y-2 border-ink bg-surface px-gutter py-4">
            {list}
          </ul>
        </details>
      </nav>
    </>
  );
}
