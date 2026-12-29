"use client";

import { useActionState } from "react";
import { logOut } from "@/lib/auth/actions";

export function LogOutButton({ to }: { to: "/login" | "/admin" | "/investors" }) {
  const [state, action, working] = useActionState(logOut, {});
  return (
    <form action={action}>
      <input type="hidden" name="to" value={to} />
      <button
        type="submit"
        disabled={working}
        className="inline-flex min-h-11 cursor-pointer items-center text-small font-bold underline-offset-4 hover:underline disabled:cursor-not-allowed"
      >
        {working ? "Logging out…" : "Log out"}
      </button>
      {state.error ? (
        <p role="alert" className="max-w-text text-small font-bold">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}
