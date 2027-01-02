import type { Metadata } from "next";
import { ForgottenForm } from "@/components/auth/forgotten-form";
import { Notice } from "@/components/notice";
import { PageHeading } from "@/components/page-heading";
import { PrivateShell } from "@/components/private-shell";
import { TextLink } from "@/components/text-link";
import { recoveryWorks } from "@/lib/auth/recovery";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Forgotten password", robots: { index: false } };

/** Public, like the login of staff. It says nothing about any account. */
export default function ForgottenPage() {
  return (
    <PrivateShell area="Staff">
      <TextLink href="/admin">Staff login</TextLink>
      <div className="mt-6">
        <PageHeading title="Forgotten your password?">
          <p>
            For staff. We send a code to the email that you confirmed under “Your account”. You
            still need your authenticator app to log in afterwards.
          </p>
        </PageHeading>
      </div>
      <div className="mt-12">
        {recoveryWorks() ? (
          <ForgottenForm />
        ) : (
          <Notice title="The site cannot send email yet.">
            <p>Ask the owner for a new password.</p>
          </Notice>
        )}
      </div>
    </PrivateShell>
  );
}
