"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { logActivity, notLogged } from "@/lib/activity-log";
import { safeReason } from "@/lib/supabase/safe-reason";
import {
  listAuthenticators,
  mostAuthenticators,
  type NewAuthenticator,
  passCode,
  startAuthenticator,
  unregisterAuthenticator,
} from "./authenticator";
import { changeOwnPassword } from "./change-password";
import { messages } from "./messages";
import { ownerGate, readSession, requireOwner } from "./session";
import { deleteCurrentSession, signIn, type SignInResult } from "./sign-in";
import type { FormState } from "./types";

const ownerArea = z.enum(["/admin", "/investors"]).catch("/admin");
const codeText = z
  .string()
  .transform((text) => text.replace(/\s/g, ""))
  .pipe(z.string().regex(/^[0-9]{6}$/));
const factorId = z.uuid();

function loginProblem(result: Exclude<SignInResult, "ok">, form: FormData): FormState {
  const typed = form.get("identifier");
  return {
    error: messages[result],
    values: { identifier: typeof typed === "string" ? typed.slice(0, 254) : "" },
  };
}

/** Public: this is the investor login. */
export async function signInInvestor(_state: FormState, form: FormData): Promise<FormState> {
  const result = await signIn("investor", Object.fromEntries(form));
  if (result !== "ok") return loginProblem(result, form);
  // /login shows the change-password screen first when the password is temporary.
  redirect("/login");
}

/** Public: this is the owner login. */
export async function signInOwner(_state: FormState, form: FormData): Promise<FormState> {
  const result = await signIn("owner", Object.fromEntries(form));
  if (result !== "ok") return loginProblem(result, form);
  redirect(ownerArea.parse(form.get("area")));
}

/** Any signed-in investor, also while their password is temporary. */
export async function changeInvestorPassword(_state: FormState, form: FormData): Promise<FormState> {
  const session = await readSession();
  if (session.state !== "signed-in" || session.caller.role !== "investor") redirect("/login");
  const state = await changeOwnPassword(session.caller, Object.fromEntries(form));
  if (state.done && session.caller.mustChangePassword) redirect("/portal");
  return state;
}

/** The owner, once any registered authenticator has been passed. */
export async function changeOwnerPassword(_state: FormState, form: FormData): Promise<FormState> {
  const area = ownerArea.parse(form.get("area"));
  const gate = await ownerGate();
  if (gate.step !== "password" && gate.step !== "ready") redirect(area);
  const state = await changeOwnPassword(gate.caller, Object.fromEntries(form));
  if (!state.done) return state;
  // At first setup there is no authenticator yet, so the database does not
  // accept a log entry from this session.
  if (gate.caller.passedCode) {
    const logged = await logActivity("owner.password-changed", {
      id: gate.caller.id,
      label: gate.caller.fullName,
    });
    if (!logged) state.done += ` ${notLogged}`;
  }
  if (gate.step === "password") redirect(area);
  return state;
}

/** The owner, at the authenticator step of the login. */
export async function submitCode(_state: FormState, form: FormData): Promise<FormState> {
  const area = ownerArea.parse(form.get("area"));
  const gate = await ownerGate();
  if (gate.step !== "code") redirect(area);
  const code = codeText.safeParse(form.get("code"));
  if (!code.success) return { fields: { code: "Enter the 6 digits from your app." } };

  let ids: string[];
  try {
    ids = (await listAuthenticators()).map(({ id }) => id);
  } catch (error) {
    console.error("Authenticators could not be read:", safeReason(error));
    return { error: messages.unavailable };
  }
  const result = await passCode(gate.caller, ids, code.data);
  if (result === "incorrect") return { fields: { code: messages.wrongCode } };
  if (result !== "ok") return { error: messages[result] };
  redirect(area);
}

export type SetupState = FormState & { authenticator?: NewAuthenticator };

/**
 * The first authenticator during setup, or a backup. While one is registered,
 * a session that has not passed its code is at the "code" step and stops here.
 */
export async function beginAuthenticator(_state: SetupState, form: FormData): Promise<SetupState> {
  const area = ownerArea.parse(form.get("area"));
  const gate = await ownerGate();
  if (gate.step !== "setup" && gate.step !== "ready") redirect(area);
  try {
    if ((await listAuthenticators()).length >= mostAuthenticators) {
      return { error: "Two authenticators are already registered. Remove one first." };
    }
    return { authenticator: await startAuthenticator() };
  } catch (error) {
    console.error("An authenticator was not started:", safeReason(error));
    return { error: messages.failed };
  }
}

export type ConfirmState = FormState & { addedId?: string };

/** Finishes what beginAuthenticator() started. */
export async function confirmAuthenticator(
  _state: ConfirmState,
  form: FormData,
): Promise<ConfirmState> {
  const area = ownerArea.parse(form.get("area"));
  const gate = await ownerGate();
  if (gate.step !== "setup" && gate.step !== "ready") redirect(area);
  const id = factorId.safeParse(form.get("factorId"));
  const code = codeText.safeParse(form.get("code"));
  if (!id.success) return { error: messages.failed };
  if (!code.success) return { fields: { code: "Enter the 6 digits from your app." } };

  const result = await passCode(gate.caller, [id.data], code.data);
  if (result === "incorrect") return { fields: { code: messages.wrongCode } };
  if (result !== "ok") return { error: messages[result] };

  // The session has now passed a code, also when this was the first one.
  const logged = await logActivity("owner.authenticator-added", {
    id: id.data,
    label: gate.step === "setup" ? "First authenticator" : "Backup authenticator",
  });
  if (gate.step === "setup") redirect(area);
  refresh();
  return {
    addedId: id.data,
    done: logged ? "The authenticator is added." : `The authenticator is added. ${notLogged}`,
  };
}

/** Needs a session that has passed a code. The last one always stays. */
export async function removeAuthenticator(_state: FormState, form: FormData): Promise<FormState> {
  await requireOwner("/admin");
  const id = factorId.safeParse(form.get("factorId"));
  if (!id.success) return { error: messages.failed };
  try {
    const registered = await listAuthenticators();
    const target = registered.find((authenticator) => authenticator.id === id.data);
    if (!target) return { error: "That authenticator is already gone." };
    if (registered.length < 2) return { error: "You cannot remove your only authenticator." };
    await unregisterAuthenticator(target.id);
    const logged = await logActivity("owner.authenticator-removed", {
      id: target.id,
      label: target.name,
    });
    refresh();
    return { done: logged ? `${target.name} is removed.` : `${target.name} is removed. ${notLogged}` };
  } catch (error) {
    console.error("An authenticator was not removed:", safeReason(error));
    return { error: messages.failed };
  }
}

/** Public: it only ever ends the caller's own session. */
export async function logOut(_state: FormState, form: FormData): Promise<FormState> {
  const to = z.enum(["/login", "/admin", "/investors"]).catch("/login").parse(form.get("to"));
  let deleted = false;
  try {
    deleted = await deleteCurrentSession();
  } catch (error) {
    console.error("A log out failed:", safeReason(error));
  }
  if (!deleted) return { error: messages.notLoggedOut };
  redirect(to);
}
