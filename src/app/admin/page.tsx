import type { Metadata } from "next";
import { OwnerEntrance } from "@/components/auth/owner-entrance";
import { PageHeading } from "@/components/page-heading";
import { ownerMenu, PrivateShell } from "@/components/private-shell";
import { TextLink } from "@/components/text-link";
import { ownerGate } from "@/lib/auth/session";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Website", robots: { index: false } };

export default async function AdminPage() {
  const gate = await ownerGate();
  if (gate.step !== "ready") return <OwnerEntrance area="/admin" step={gate.step} />;
  return (
    <PrivateShell area="Site management" menu={ownerMenu} current="/admin" logOutTo="/admin">
      <PageHeading title="Website" />
      <section className="mt-10 max-w-text border-t-2 border-ink pt-6">
        <h2 className="text-title font-bold">
          <TextLink href="/admin/pages">Pages</TextLink>
        </h2>
        <p>Write, arrange and publish the pages of the public site.</p>
      </section>
      <section className="mt-10 max-w-text border-t-2 border-ink pt-6">
        <h2 className="text-title font-bold">
          <TextLink href="/admin/research">Public research</TextLink>
        </h2>
        <p>Write articles and upload PDFs that everyone can read.</p>
      </section>
      <section className="mt-10 max-w-text border-t-2 border-ink pt-6">
        <h2 className="text-title font-bold">
          <TextLink href="/admin/menu">Menu</TextLink>
        </h2>
        <p>Choose the order and the labels of the links at the top of the site.</p>
      </section>
    </PrivateShell>
  );
}
