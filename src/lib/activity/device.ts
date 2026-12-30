/*
 * The kind of device, from what the browser says about itself: "Firefox on
 * Windows, computer". No version and nothing else, so it does not single anybody
 * out. A browser can say anything, so this is a hint and no proof. The database
 * keeps only a text of exactly this form.
 */

const browsers: readonly [RegExp, string][] = [
  [/\bEdgA?\/|\bEdgiOS\//, "Edge"],
  [/\bOPR\/|\bOPiOS\//, "Opera"],
  [/\bSamsungBrowser\//, "Samsung Internet"],
  [/\bFirefox\/|\bFxiOS\//, "Firefox"],
  [/\bChrome\/|\bCriOS\//, "Chrome"],
  [/\bSafari\//, "Safari"],
];
const systems: readonly [RegExp, string][] = [
  [/\biPhone\b|\biPad\b|\biPod\b/, "iOS"],
  [/\bAndroid\b/, "Android"],
  [/\bWindows\b/, "Windows"],
  [/\bCrOS\b/, "ChromeOS"],
  [/\bMacintosh\b/, "macOS"],
  [/\bLinux\b/, "Linux"],
];

export function describeDevice(userAgent: string | null): string {
  const text = (userAgent ?? "").slice(0, 500);
  const find = (list: readonly [RegExp, string][], otherwise: string) =>
    list.find(([pattern]) => pattern.test(text))?.[1] ?? otherwise;
  const system = find(systems, "unknown system");
  const kind =
    /\biPad\b/.test(text) || (system === "Android" && !/\bMobile\b/.test(text))
      ? "tablet"
      : /\bMobile\b|\biPhone\b/.test(text)
        ? "phone"
        : "computer";
  return `${find(browsers, "Unknown browser")} on ${system}, ${kind}`;
}
