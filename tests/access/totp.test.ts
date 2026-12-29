import { expect, test } from "vitest";
import { totpCode } from "./totp.mts";

// The last six digits of the SHA-1 examples in RFC 6238, appendix B.
const secret = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";

test.each([
  [59, "287082"],
  [1111111109, "081804"],
  [1234567890, "005924"],
  [20000000000, "353130"],
])("matches the published code at %i seconds", (seconds, code) => {
  expect(totpCode(secret, seconds * 1000)).toBe(code);
});
