import { Mail } from "lucide-react";
import type { ReactNode } from "react";
import { CopyLink } from "./copy-link";
import { FacebookIcon, LinkedInIcon, XIcon } from "./share-icons";

export const shareStyle =
  "inline-flex size-11 cursor-pointer items-center justify-center border-2 border-ink bg-surface text-ink hover:bg-ink hover:text-surface";

/**
 * Plain links that open the other site. Nothing of that site is loaded here, so
 * it learns nothing about a reader who does not press one.
 */
export function shareTargets(address: string, title: string) {
  const [url, text] = [encodeURIComponent(address), encodeURIComponent(title)];
  return {
    linkedIn: `https://www.linkedin.com/sharing/share-offsite/?url=${url}`,
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${url}`,
    x: `https://x.com/intent/tweet?url=${url}&text=${text}`,
    email: `mailto:?subject=${text}&body=${text}%0A${url}`,
  };
}

/** For public items only. */
export function ShareLinks({ address, title }: { address: string; title: string }) {
  const to = shareTargets(address, title);
  return (
    <section aria-label="Share" className="lg:justify-self-end">
      <ul className="flex flex-wrap gap-2 lg:flex-col">
        <OtherSite href={to.linkedIn} name="LinkedIn" icon={<LinkedInIcon />} />
        <OtherSite href={to.facebook} name="Facebook" icon={<FacebookIcon />} />
        <OtherSite href={to.x} name="X" icon={<XIcon />} />
        <li>
          <a href={to.email} aria-label="Share by email" title="Share by email" className={shareStyle}>
            <Mail aria-hidden="true" className="size-5" />
          </a>
        </li>
        <li>
          <CopyLink address={address} className={shareStyle} />
        </li>
      </ul>
    </section>
  );
}

function OtherSite({ href, name, icon }: { href: string; name: string; icon: ReactNode }) {
  const label = `Share on ${name} (new tab)`;
  return (
    <li>
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={label}
        title={label}
        className={shareStyle}
      >
        {icon}
      </a>
    </li>
  );
}
