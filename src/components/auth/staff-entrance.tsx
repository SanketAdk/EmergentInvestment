import { PageHeading } from "@/components/page-heading";
import { Notice } from "@/components/notice";
import { PrivateShell } from "@/components/private-shell";
import { messages } from "@/lib/auth/messages";
import type { StaffStep } from "@/lib/auth/staff-step";
import type { StaffArea } from "@/lib/auth/types";
import { AuthenticatorSetup } from "./authenticator-setup";
import { ChangePasswordForm } from "./change-password-form";
import { LoginCodeForm } from "./code-form";
import { LoginForm } from "./login-form";

type Props = { area: StaffArea; step: Exclude<StaffStep, "ready"> };

const titles = {
  login: "Staff login",
  unavailable: "Staff login",
  code: "Enter your code",
  password: "Choose a new password",
  setup: "Set up your authenticator",
};

/** What /admin and /investors show until somebody has finished logging in. */
export function StaffEntrance({ area, step }: Props) {
  const started = step !== "login" && step !== "unavailable";
  return (
    <PrivateShell area="Staff" logOutTo={started ? area : undefined}>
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
