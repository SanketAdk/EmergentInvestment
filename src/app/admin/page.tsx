import type { Metadata } from "next";
import { OwnerEntrance } from "@/components/auth/owner-entrance";
import { PageHeading } from "@/components/page-heading";
import { ownerMenu, PrivateShell } from "@/components/private-shell";
import { ownerGate } from "@/lib/auth/session";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Site management", robots: { index: false } };

export default async function AdminPage() {
  const gate = await ownerGate();
  if (gate.step !== "ready") return <OwnerEntrance area="/admin" step={gate.step} />;
  return (
    <PrivateShell area="Site management" menu={ownerMenu} logOutTo="/admin">
      <PageHeading title="Site management">
        <p>There is nothing to manage here yet.</p>
      </PageHeading>
    </PrivateShell>
  );
}
