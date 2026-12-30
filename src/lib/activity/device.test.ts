import { describe, expect, it } from "vitest";
import { describeDevice } from "./device";

const chrome = "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0";

describe("the kind of device", () => {
  it.each([
    [`Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${chrome} Safari/537.36`, "Chrome on Windows, computer"],
    [`Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${chrome} Safari/537.36 Edg/140.0.0.0`, "Edge on Windows, computer"],
    [`Mozilla/5.0 (Linux; Android 15; K) ${chrome} Mobile Safari/537.36`, "Chrome on Android, phone"],
    [`Mozilla/5.0 (Linux; Android 15; K) ${chrome} Safari/537.36`, "Chrome on Android, tablet"],
    ["Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0", "Firefox on Linux, computer"],
    [
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
      "Safari on iOS, phone",
    ],
    [null, "Unknown browser on unknown system, computer"],
    ["<script>9800000000", "Unknown browser on unknown system, computer"],
  ])("%s", (text, expected) => {
    expect(describeDevice(text)).toBe(expected);
    // The form that the database accepts.
    expect(expected).toMatch(/^[A-Za-z ]{1,30} on [A-Za-z ]{1,30}, (phone|tablet|computer)$/);
  });
});
