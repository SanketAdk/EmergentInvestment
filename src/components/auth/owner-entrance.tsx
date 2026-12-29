import { PageHeading } from "@/components/page-heading";
import { Notice } from "@/components/notice";
import { PrivateShell } from "@/components/private-shell";
import { messages } from "@/lib/auth/messages";
import type { OwnerStep } from "@/lib/auth/owner-step";
import type { OwnerArea } from "@/lib/auth/types";
import { AuthenticatorSetup } from "./authenticator-setup";
import { ChangePasswordForm } from "./change-password-form";
import { LoginCodeForm } from "./code-form";
import { LoginForm } from "./login-form";

type Props = { area: OwnerArea; step: Exclude<OwnerStep, "ready"> };

const titles = {
  login: "Owner login",
  unavailable: "Owner login",
  code: "Enter your code",
  password: "Choose a new password",
  setup: "Set up your authenticator",
};

/** What /admin and /investors show until the owner has finished logging in. */
export function OwnerEntrance({ area, step }: Props) {
  const started = step !== "login" && step !== "unavailable";
  return (
    <PrivateShell area="Owner" logOutTo={started ? area : undefined}>
      <PageHeading title={titles[step]}>
        {step === "password" ? <p>You are using a temporary password. Replace it to go on.</p> : null}
        {step === "setup" ? (
          <p>You will need a code from an authenticator app each time you log in.</p>
        ) : null}
      </PageHeading>
      {/* The key gives each step a fresh form. */}
      <div key={step} className="mt-12">
        {step === "login" ? <LoginForm area={area} /> : null}
        {step === "unavailable" ? <Notice tone="error" title={messages.unavailable} /> : null}
        {step === "code" ? <LoginCodeForm area={area} /> : null}
        {step === "password" ? <ChangePasswordForm area={area} temporary /> : null}
        {step === "setup" ? <AuthenticatorSetup area={area} label="Show the QR code" /> : null}
      </div>
    </PrivateShell>
  );
}
