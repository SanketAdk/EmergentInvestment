type Data = Record<string, unknown>;

/** Without "<", so that no text in it can end the script it stands in. */
export const structuredData = (data: Data): string =>
  JSON.stringify({ "@context": "https://schema.org", ...data }).replace(/</g, "\\u003c");

/** Tells search engines what a public page is about. It is data, and never runs. */
export const StructuredData = ({ data }: { data: Data }) => (
  <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: structuredData(data) }} />
);
