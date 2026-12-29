/** Company details from section 8 of docs/SPEC.md. */
export const site = {
  name: "Emergent Investment",
  address: "Dillibazar Height, Kathmandu",
  email: "investmentemergent@gmail.com",
  phone: "+977 9840329488",
  phoneHref: "tel:+9779840329488",
} as const;

/** Add an item only when its page exists. */
export const mainMenu = [{ label: "Contact", href: "/#contact" }] as const;
