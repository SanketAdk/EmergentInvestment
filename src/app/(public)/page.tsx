import { PageHeading } from "@/components/page-heading";
import { TextLink } from "@/components/text-link";
import { site } from "@/lib/site";
import { homeCopy } from "./home-copy";

export default function HomePage() {
  return (
    <>
      <section className="mx-auto max-w-page px-gutter py-section">
        <PageHeading title={homeCopy.heading}>
          <p>{homeCopy.intro}</p>
        </PageHeading>
      </section>

      <section className="theme-dark">
        <div className="mx-auto max-w-page px-gutter py-section">
          <p className="max-w-[20ch] text-heading font-extrabold tracking-tight">
            {homeCopy.noAdvice}
          </p>
        </div>
      </section>

      <section
        id="contact"
        aria-labelledby="contact-heading"
        className="mx-auto max-w-page px-gutter py-section"
      >
        <h2
          id="contact-heading"
          className="text-heading font-extrabold tracking-tight"
        >
          {homeCopy.contactHeading}
        </h2>
        <address className="mt-8 space-y-3 text-lead not-italic">
          <p>{site.address}</p>
          <p>
            <TextLink href={`mailto:${site.email}`} className="wrap-anywhere">
              {site.email}
            </TextLink>
          </p>
          <p>
            <TextLink href={site.phoneHref}>{site.phone}</TextLink>
          </p>
        </address>
      </section>
    </>
  );
}
