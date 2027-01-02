"use client";

import { Eye, EyeOff } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useHydrated } from "@/components/accounts/hydrated";
import { describeField, FieldFrame, fieldStyle } from "@/components/form-field";

type Props = {
  name: string;
  /** Needed only if the same name appears twice on a page. */
  id?: string;
  label: string;
  hint?: string;
  error?: string;
  done?: string;
  autoComplete: "current-password" | "new-password";
  maxLength?: number;
  required?: boolean;
};

/**
 * Every password is typed here. What is typed stays in the field itself: it is
 * never kept in our own state, and only the kind of field changes when it is
 * shown. Sending the form or leaving the page hides it again.
 */
export function PasswordField({ name, id = name, label, hint, error, done, ...rest }: Props) {
  const field = useRef<HTMLInputElement>(null);
  const [shown, setShown] = useState(false);
  const ready = useHydrated();
  const frame = { id, hint, error, done };

  useEffect(() => {
    const form = field.current?.form;
    // At once, so that the browser sees a password field when the form goes off.
    const hide = () => flushSync(() => setShown(false));
    form?.addEventListener("submit", hide);
    window.addEventListener("pagehide", hide);
    return () => {
      form?.removeEventListener("submit", hide);
      window.removeEventListener("pagehide", hide);
    };
  }, []);

  function toggle() {
    const input = field.current;
    if (!input) return;
    // Some browsers move the cursor when the kind of field changes.
    const { selectionStart, selectionEnd, selectionDirection } = input;
    flushSync(() => setShown(!shown));
    input.setSelectionRange(selectionStart, selectionEnd, selectionDirection ?? undefined);
  }

  return (
    <FieldFrame {...frame} label={label}>
      <div className="relative">
        <input
          {...rest}
          {...describeField(frame)}
          ref={field}
          id={id}
          name={name}
          type={shown ? "text" : "password"}
          // While it is shown, the browser must not correct it or send it to a spelling service.
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          className={`${fieldStyle(error)} password-field pr-14`}
        />
        {/* Without scripts it could do nothing, so it is not there. */}
        {ready ? (
          <button
            type="button"
            aria-label={shown ? "Hide password" : "Show password"}
            // Several fields can stand in one form.
            aria-describedby={`${id}-label`}
            aria-controls={id}
            // A press with a mouse or finger leaves the cursor in the field.
            onMouseDown={(event) => event.preventDefault()}
            onClick={toggle}
            className="absolute inset-y-0 right-0 flex w-12 cursor-pointer items-center justify-center text-ink focus-visible:-outline-offset-4"
          >
            {shown ? (
              <EyeOff aria-hidden="true" className="size-5" />
            ) : (
              <Eye aria-hidden="true" className="size-5" />
            )}
          </button>
        ) : null}
      </div>
    </FieldFrame>
  );
}
