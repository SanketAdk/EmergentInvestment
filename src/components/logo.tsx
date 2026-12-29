import type { SiteDetails } from "@/lib/settings/details";
import { GemMark } from "./gem-mark";

export function Logo() {
  return (
    <span className="inline-flex items-center gap-3">
      <GemMark className="h-9 w-auto shrink-0" />
      <span className="font-bold leading-none tracking-tight">
        <span className="block text-title leading-none">Emergent</span>
        <span className="block text-body leading-none">Investment</span>
      </span>
    </span>
  );
}

/**
 * The owner's own logo, or the one that is built in. The link around it, or the
 * name beside it, says whose it is. On black it gets a white box, because its
 * colours are not known here.
 */
export function SiteLogo({ logo }: { logo: SiteDetails["logo"] }) {
  if (!logo) return <Logo />;
  return (
    <span className="inline-block bg-white in-[.theme-dark]:p-3">
      {/* It is small and already in our own bucket, so next/image has no use for it. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img {...logo} alt="" className="h-10 w-auto max-w-52 object-contain" />
    </span>
  );
}
