import type { Metadata } from "next";
import { StaffEntrance } from "@/components/auth/staff-entrance";
import { PageHeading } from "@/components/page-heading";
import { StaffShell } from "@/components/staff-shell";
import { TextLink } from "@/components/text-link";
import { staffGate } from "@/lib/auth/session";
import { isManagerRole } from "@/lib/auth/types";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Website", robots: { index: false } };

const screens = [
  { href: "/admin/pages", title: "Pages", about: "Write, arrange and publish the pages of the public site." },
  { href: "/admin/research", title: "Public research", about: "Write articles and upload PDFs that everyone can read." },
  { href: "/admin/messages", title: "Messages", about: "Read what people sent with the contact form." },
  { href: "/admin/menu", title: "Menu", about: "Choose the order and the labels of the links at the top of the site." },
  { href: "/admin/settings", title: "Settings", about: "Address, phone, email, social links, footer, logo and the welcome text of the portal." },
  { href: "/admin/media", title: "Images", about: "See every image, and where it is used." },
] as const;
const forManagers = [
  { href: "/admin/activity", title: "Activity log", about: "See what was changed, and when." },
] as const;

export default async function AdminPage() {
  const gate = await staffGate();
  if (gate.step !== "ready") return <StaffEntrance area="/admin" step={gate.step} />;
  const shown = isManagerRole(gate.caller.role) ? [...screens, ...forManagers] : screens;
  return (
    <StaffShell area="Site management" current="/admin" logOutTo="/admin">
      <PageHeading title="Website" />
      <div className="mt-10 grid gap-x-12 gap-y-10 md:grid-cols-2">
        {shown.map(({ href, title, about }) => (
          <section key={href} className="max-w-text border-t-2 border-ink pt-6">
            <h2 className="text-title font-bold">
              <TextLink href={href}>{title}</TextLink>
            </h2>
            <p>{about}</p>
          </section>
        ))}
      </div>
    </StaffShell>
  );
}
