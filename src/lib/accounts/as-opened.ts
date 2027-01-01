/*
 * The form of an account carries the details as they were when its screen was
 * opened. An old screen must not put back what somebody else changed since.
 */

export const openedField = "opened";

type Details = { name: string; username?: string | null; email: string | null; phone?: string | null };

export const asOpened = ({ name, username, email, phone }: Details): string =>
  JSON.stringify([name, username ?? "", email ?? "", phone ?? ""]);

export const changedMeanwhile =
  "Somebody else changed these details in the meantime, so nothing was saved. Load the page again, then make your change.";

export const isOld = (form: FormData, now: Details): boolean => form.get(openedField) !== asOpened(now);
