import { z } from "zod";

/* What the password box in the editor asks the server, and what it answers. */

const item = z.uuid();

export const passwordRequest = z.discriminatedUnion("do", [
  z.object({ do: z.literal("create"), item, file: z.uuid() }),
  z.object({ do: z.literal("show"), item }),
  z.object({ do: z.literal("copy"), item }),
  z.object({ do: z.literal("change"), item }),
  // Passes a new authenticator code, in the session that is open.
  z.object({
    do: z.literal("code"),
    code: z
      .string()
      .max(50)
      .transform((text) => text.replace(/\s/g, ""))
      .pipe(z.string().regex(/^[0-9]{6}$/)),
  }),
]);
export type PasswordRequest = z.input<typeof passwordRequest>;

export type PasswordReply =
  /** `password` only after "show" and "copy". */
  | { result: "done"; password?: string }
  /** The last code was passed more than ten minutes ago. */
  | { result: "needs-code" }
  | { result: "wrong-code"; message: string }
  | { result: "signed-out" }
  | { result: "failed"; message: string };
