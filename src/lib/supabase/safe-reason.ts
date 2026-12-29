/** What may go in the server log about an error: a code or a name, never its
 *  message, which can hold an email address or a phone number. */
export function safeReason(error: unknown): string {
  if (!(error instanceof Error)) {
    const code = (error as { code?: unknown } | null)?.code;
    return typeof code === "string" && code ? code : "unknown error";
  }
  // Our own message, which names a setting and never its value.
  if (error.name === "SettingError") return error.message;
  const code = (error as { code?: unknown }).code;
  return typeof code === "string" && code ? `${error.name} ${code}` : error.name;
}
