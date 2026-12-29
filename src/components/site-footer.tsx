import { site } from "@/lib/site";
import { Logo } from "./logo";
import { TextLink } from "./text-link";

export function SiteFooter() {
  return (
    <footer id="contact" className="theme-dark">
      <div className="mx-auto grid max-w-page gap-10 px-gutter py-16 md:grid-cols-2">
        <Logo />
        <div className="space-y-2">
          <address className="space-y-2 not-italic">
            <p>{site.address}</p>
            <p>
              <TextLink href={`mailto:${site.email}`}>{site.email}</TextLink>
            </p>
            <p>
              <TextLink href={site.phoneHref}>{site.phone}</TextLink>
            </p>
          </address>
          {/* A marked gap. Replace with real links from the owner. */}
          <p className="text-small text-muted">
            [Facebook, Instagram and LinkedIn: links to come]
          </p>
        </div>
      </div>
    </footer>
  );
}
