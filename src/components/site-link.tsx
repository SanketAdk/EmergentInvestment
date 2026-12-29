import Link from "next/link";
import type { ComponentProps } from "react";
import { privatePaths } from "@/lib/security-headers";

type Props = Omit<ComponentProps<"a">, "href" | "ref"> & { href: string };

/**
 * A link the owner typed, already checked by isSafeLink(). A private area needs
 * a full page load, because its Content Security Policy is stricter.
 */
export function SiteLink({ href, ...rest }: Props) {
  const area = /^\/([^/?#]*)/.exec(href)?.[1]?.toLowerCase();
  const isPublicPage = area !== undefined && !privatePaths.some((path) => path === area);
  return isPublicPage ? <Link href={href} {...rest} /> : <a href={href} {...rest} />;
}
