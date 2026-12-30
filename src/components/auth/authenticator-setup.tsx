"use client";

import Image from "next/image";
import { useActionState } from "react";
import { Button } from "@/components/button";
import { FormMessage } from "@/components/form-message";
import { beginAuthenticator, confirmAuthenticator } from "@/lib/auth/actions";
import type { StaffArea } from "@/lib/auth/types";
import { CodeForm } from "./code-form";

type Props = {
  area: StaffArea;
  label: string;
  /** No more can be added. Keep this on the page all the same: when the last
   *  one is added the page refreshes, and this still has to say so. */
  full?: boolean;
};

/** Shows the QR code and the key once. A refresh starts again with new ones. */
export function AuthenticatorSetup({ area, label, full = false }: Props) {
  const [state, action, working] = useActionState(beginAuthenticator, {});
  const [confirmed, confirm, confirming] = useActionState(confirmAuthenticator, {});
  const { authenticator } = state;

  if (!authenticator || authenticator.id === confirmed.addedId) {
    // Once one is removed again, "added" is old news and the button is back.
    if (full) return <FormMessage state={confirmed} />;
    return (
      <form action={action} className="space-y-8">
        <FormMessage state={state} />
        <input type="hidden" name="area" value={area} />
        <Button type="submit" working={working}>
          {label}
        </Button>
      </form>
    );
  }
  return (
    <div className="max-w-text space-y-8">
      <p>Scan this with your authenticator app, then enter the code it shows.</p>
      <Image
        src={authenticator.qrCode}
        alt="QR code for your authenticator app"
        width={240}
        height={240}
        unoptimized
        className="border-2 border-control bg-white p-3"
      />
      <div>
        <p className="font-bold">Cannot scan it? Type this key into the app:</p>
        <p className="mt-2 text-title break-all">{authenticator.key}</p>
      </div>
      <CodeForm
        area={area}
        factorId={authenticator.id}
        // A finished answer belongs to an authenticator added earlier.
        state={confirmed.addedId ? {} : confirmed}
        action={confirm}
        working={confirming}
      />
    </div>
  );
}
