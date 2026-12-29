import { ButtonLink } from "./button";
import { PageHeading } from "./page-heading";

export function PageNotFound() {
  return (
    <section className="mx-auto max-w-page px-gutter py-section">
      <PageHeading title="Page not found" />
      <ButtonLink href="/" className="mt-10">
        Go to the home page
      </ButtonLink>
    </section>
  );
}
