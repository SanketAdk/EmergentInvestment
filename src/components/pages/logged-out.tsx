import { Notice } from "@/components/notice";

/** For when the session has ended. The page behind it stays as it is. */
export function LoggedOut({ then }: { then: string }) {
  return (
    <Notice tone="error" title="You have been logged out. Nothing you typed here is lost.">
      <p>
        <a
          href="/admin"
          target="_blank"
          rel="noopener"
          className="font-bold underline decoration-2 underline-offset-4 hover:decoration-4"
        >
          Log in again in a new tab
        </a>
        , with your password and code. Then come back to this tab and {then}. Do not close or reload
        this tab before that.
      </p>
    </Notice>
  );
}
