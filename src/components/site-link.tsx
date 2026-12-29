import Link from "next/link";
import type { ReactNode } from "react";
import { privatePaths } from "@/lib/security-headers";

type Props = { href: string; className?: string; children: ReactNode };

/**
 * A link the owner typed, already checked by isSafeLink(). A private area needs
 * a full page load, because its Content Security Policy is stricter.
 */
export function SiteLink({ href, className, children }: Props) {
  const area = /^\/([^/?#]*)/.exec(href)?.[1]?.toLowerCase();
  const isPublicPage = area !== undefined && !privatePaths.some((path) => path === area);
  return isPublicPage ? (
    <Link href={href} className={className}>
      {children}
    </Link>
  ) : (
    <a href={href} className={className}>
      {children}
    </a>
  );
}
