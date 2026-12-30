import { notFound } from "next/navigation";

// Made on every visit, so that it carries the nonce of this area. The stored "not
// found" of the public site has none, and the browser would show an empty page.
export const dynamic = "force-dynamic";

/** Every address here that does not exist. The same answer for everybody. */
export default function UnknownAddress(): never {
  notFound();
}
