// Used by the scripts too, so it imports nothing from the app.
import { randomInt } from "node:crypto";

// Lower case only, so nobody has to say "capital". No vowels, so no words.
// Left out because they look alike: l and 1, o and 0, i.
const letters = "bcdfghjkmnpqrstvwxyz";
const digits = "23456789";
const characters = letters + digits;

/** Four groups of four, such as "kmtw-7394-hpxr-2856". About 77 bits. */
export function temporaryPassword(): string {
  for (;;) {
    const groups = Array.from({ length: 4 }, () =>
      Array.from({ length: 4 }, () => characters.charAt(randomInt(characters.length))).join(""),
    );
    const password = groups.join("-");
    // Supabase asks for both. Nearly every password has them.
    if (/[a-z]/.test(password) && /[0-9]/.test(password)) return password;
  }
}
