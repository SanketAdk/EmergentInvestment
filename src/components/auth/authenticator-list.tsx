"use client";

import { useActionState } from "react";
import { Button } from "@/components/button";
import { FormMessage } from "@/components/form-message";
import { removeAuthenticator } from "@/lib/auth/actions";

type Props = { authenticators: readonly { id: string; name: string; added: string }[] };

/** One form state for the whole list, so its message outlives the removed row. */
export function AuthenticatorList({ authenticators }: Props) {
  const [state, action, working] = useActionState(removeAuthenticator, {});
  const canRemove = authenticators.length > 1;
  return (
    <div className="max-w-text space-y-6">
      <FormMessage state={state} />
      <ul className="divide-y divide-line border-y border-line">
        {authenticators.map(({ id, name, added }) => (
          <li key={id} className="flex flex-wrap items-center justify-between gap-4 py-5">
            <div>
              <p className="font-bold">{name}</p>
              <p className="text-small text-muted">Added {added}</p>
            </div>
            {canRemove ? (
              <form action={action}>
                <input type="hidden" name="factorId" value={id} />
                <Button type="submit" variant="outline" disabled={working}>
                  Remove<span className="sr-only"> {name}</span>
                </Button>
              </form>
            ) : null}
          </li>
        ))}
      </ul>
      {canRemove ? null : (
        <p className="text-small text-muted">
          Your only authenticator cannot be removed. Add another one first.
        </p>
      )}
    </div>
  );
}
