import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ChangePasswordForm } from "@/components/auth/change-password-form";
import { LoginForm } from "@/components/auth/login-form";
import { Notice } from "@/components/notice";
import { PageHeading } from "@/components/page-heading";
import { PrivateShell } from "@/components/private-shell";
import { LiveHeaderOrLogin } from "@/components/site-header";
import { SiteShell } from "@/components/site-shell";
import { TextLink } from "@/components/text-link";
import { messages } from "@/lib/auth/messages";
import { readSession } from "@/lib/auth/session";
import { site } from "@/lib/site";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Investor Login",
  robots: { index: false },
};

export default async function LoginPage() {
  const session = await readSession();

  if (session.state === "signed-in" && session.caller.role === "investor") {
    if (!session.caller.mustChangePassword) redirect("/portal");
    return (
      <PrivateShell area="Investor portal" logOutTo="/login">
        <PageHeading title="Choose a new password">
          <p>You are using a temporary password. Replace it to go on.</p>
        </PageHeading>
        <div className="mt-12">
          <ChangePasswordForm temporary />
        </div>
      </PrivateShell>
    );
  }

  return (
    <SiteShell header={<LiveHeaderOrLogin />}>
      <section className="mx-auto max-w-page px-gutter py-section">
        <PageHeading title="Investor Login" />
        <div className="mt-12 space-y-12">
          {session.state === "unavailable" ? (
            <Notice tone="error" title={messages.unavailable} />
          ) : (
            <LoginForm />
          )}
          <div className="max-w-text">
            <h2 className="text-title font-bold">Forgotten your password? Contact us</h2>
            <p className="mt-2">
              <TextLink href={site.phoneHref}>{site.phone}</TextLink>
            </p>
            <p>
              <TextLink href={`mailto:${site.email}`}>{site.email}</TextLink>
            </p>
          </div>
        </div>
      </section>
    </SiteShell>
  );
}
