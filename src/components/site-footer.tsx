import type { SiteDetails } from "@/lib/settings/details";
import { builtInDetails } from "@/lib/settings/live";
import { site } from "@/lib/site";
import { ContactDetails } from "./contact/contact-details";
import { SocialLinks } from "./contact/social-links";
import { SiteLogo } from "./logo";
import { TextLink } from "./text-link";

export function SiteFooter({ details = builtInDetails }: { details?: SiteDetails }) {
  const { company, social, footer, legal, logo } = details;
  return (
    <footer className="theme-dark">
      <div className="mx-auto grid max-w-page gap-10 px-gutter py-16 md:grid-cols-2">
        <div className="space-y-6">
          <SiteLogo logo={logo} />
          {footer.note ? <p className="max-w-text wrap-break-word">{footer.note}</p> : null}
          {legal.length > 0 ? (
            <ul className="flex flex-wrap gap-x-6">
              {legal.map(({ label, href }) => (
                <li key={href}>
                  <TextLink href={href}>{label}</TextLink>
                </li>
              ))}
            </ul>
          ) : null}
          <p className="text-small text-muted">© {site.name}</p>
        </div>
        {/* Hidden below the contact section, which shows the same. See globals.css. */}
        <div className="footer-contact space-y-6">
          <ContactDetails company={company} withMap={details.withMap} />
          <SocialLinks social={social} />
        </div>
      </div>
    </footer>
  );
}
