/** Company details from section 8 of docs/SPEC.md. */
export const site = {
  name: "Emergent Investment",
  /** Without a slash at the end. For links that people pass on. */
  url: "https://emergentinvestment.com",
  address: "Dillibazar Height, Kathmandu",
  email: "investmentemergent@gmail.com",
  phone: "+977 9840329488",
  phoneHref: "tel:+9779840329488",
} as const;

/**
 * A full page load, so use a plain <a> and not <Link>. The login has a stricter
 * Content Security Policy, and a policy belongs to the page that was loaded.
 * The owner chooses its label, never its address.
 */
export const loginAddress = "/login";
