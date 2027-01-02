import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { temporaryPassword } from "@/lib/auth/temporary-password";
import { setting } from "@/lib/supabase/settings";

/*
 * The password of an exclusive PDF. The database keeps it encrypted, and the key
 * is only on our server. The id of the item is part of the lock, so that the
 * encrypted password of one item cannot be put in the place of another.
 */

/** Four groups of four, such as "kmtw-7394-hpxr-2856". The dashes belong to it. */
export const newPdfPassword = temporaryPassword;

const version = "v1";
const key = () => Buffer.from(setting("PDF_PASSWORD_KEY"), "base64");
const text = (bytes: Buffer) => bytes.toString("base64url");

export function sealPassword(password: string, item: string): string {
  const start = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), start);
  cipher.setAAD(Buffer.from(`${version}:${item}`));
  const sealed = Buffer.concat([cipher.update(password, "utf8"), cipher.final()]);
  return [version, text(start), text(sealed), text(cipher.getAuthTag())].join(".");
}

/** Throws when the key is another one, or when anything was changed. */
export function openPassword(sealed: string, item: string): string {
  const [form, ...parts] = sealed.split(".");
  const [start, body, tag] = parts.map((part) => Buffer.from(part, "base64url"));
  if (form !== version || !start || !body || tag?.length !== 16) throw new Error("Not a sealed password");
  const cipher = createDecipheriv("aes-256-gcm", key(), start, { authTagLength: 16 });
  cipher.setAAD(Buffer.from(`${version}:${item}`));
  cipher.setAuthTag(tag);
  return Buffer.concat([cipher.update(body), cipher.final()]).toString("utf8");
}
