export type Identifier = { kind: "email" | "phone" | "username"; value: string };

const nepaliDigits = "०१२३४५६७८९";

/** Lower case and trimmed, or null if it is not an email address. */
export function normalizeEmail(input: string): string | null {
  const email = input.trim().toLowerCase();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

/** E.164, or null. Without a country code the number is taken as Nepali. */
export function normalizePhone(input: string): string | null {
  const text = input
    .replace(/[०-९]/g, (digit) => String(nepaliDigits.indexOf(digit)))
    .replace(/[\s().\-\u2010-\u2015\u200b-\u200f\u202a-\u202e]/g, "");
  if (!/^\+?[0-9]+$/.test(text)) return null;

  let digits: string;
  if (text.startsWith("+")) digits = text.slice(1);
  else if (text.startsWith("00")) digits = text.slice(2);
  // A Nepali number has at most 10 digits, so a longer one already has the code.
  else if (text.startsWith("977") && text.length > 10) digits = text;
  else digits = `977${text}`;

  // The 0 dialled inside Nepal is not part of the international number.
  const national = digits.startsWith("977") ? digits.slice(3) : "";
  if (national.startsWith("0") && national.length !== 10) digits = `977${national.slice(1)}`;

  const phone = `+${digits}`;
  return /^\+[1-9][0-9]{6,14}$/.test(phone) ? phone : null;
}

/** An @ means email. Anything else is read as a phone number. */
export function parseIdentifier(input: string): Identifier | null {
  const kind = input.includes("@") ? "email" : "phone";
  const value = kind === "email" ? normalizeEmail(input) : normalizePhone(input);
  return value ? { kind, value } : null;
}

/** As the database wants it, or null. It starts with a letter, unlike a phone number. */
export function normalizeUsername(input: string): string | null {
  const username = input.trim().toLowerCase();
  return /^[a-z][a-z0-9._-]{2,29}$/.test(username) ? username : null;
}

/** For staff: an @ means email. Anything else is a username, never a phone number. */
export function parseStaffIdentifier(input: string): Identifier | null {
  const kind = input.includes("@") ? "email" : "username";
  const value = kind === "email" ? normalizeEmail(input) : normalizeUsername(input);
  return value ? { kind, value } : null;
}
