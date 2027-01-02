/** However it was typed: "no. abcd 2345" is ABCD-2345. Null when it cannot be one. */
export function tidyCopyNumber(typed: string): string | null {
  const letters = typed
    .toUpperCase()
    .replace(/^\s*NO\b\.?/, "")
    .replace(/[^0-9A-Z]/g, "");
  return /^[2-9A-HJKMNP-TV-Z]{8}$/.test(letters) ? `${letters.slice(0, 4)}-${letters.slice(4)}` : null;
}
