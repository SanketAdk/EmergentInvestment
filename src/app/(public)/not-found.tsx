import type { Metadata } from "next";
import { PageNotFound } from "@/components/page-not-found";

export const metadata: Metadata = { title: "Page not found" };

/** Inside the public layout, so that it has the menu. */
export default function NotFound() {
  return <PageNotFound />;
}
