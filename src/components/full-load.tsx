"use client";

import { useEffect } from "react";
import { isPrivatePath } from "@/lib/security-headers";

/** True for a link from a private page to a public one of this site, in the same tab. */
export const leavesPrivateArea = (link: HTMLAnchorElement) =>
  link.origin === window.location.origin &&
  isPrivatePath(window.location.pathname) &&
  !isPrivatePath(link.pathname) &&
  !link.hasAttribute("download") &&
  (!link.target || link.target === "_self");

/**
 * Such a link gets a full page load. Otherwise the browser keeps the stricter
 * policy of the private page, and the map on the public one stays shut.
 * SiteLink does the same the other way round.
 */
export function FullLoad() {
  useEffect(() => {
    function onClick(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest("a") : null;
      if (!link || !leavesPrivateArea(link)) return;
      event.preventDefault();
      window.location.assign(link.href);
    }
    // On the body, and on the way down: after the preview has stopped its links,
    // and before the router, which listens on the document on the way up.
    document.body.addEventListener("click", onClick, true);
    return () => document.body.removeEventListener("click", onClick, true);
  }, []);
  return null;
}
