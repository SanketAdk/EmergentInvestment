"use client";

import Image from "next/image";
import { useActionState } from "react";
import { Button } from "@/components/button";
import { FormMessage } from "@/components/form-message";
import { beginAuthenticator } from "@/lib/auth/actions";
import type { OwnerArea } from "@/lib/auth/types";
import { CodeForm } from "./code-form";

/** Shows the QR code and the key once. A refresh starts again with new ones. */
export function AuthenticatorSetup({ area, label }: { area: OwnerArea; label: string }) {
  const [state, action, working] = useActionState(beginAuthenticator, {});
  const { authenticator } = state;

  if (!authenticator) {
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
      <CodeForm area={area} factorId={authenticator.id} />
    </div>
  );
}
