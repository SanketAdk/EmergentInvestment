/**
 * Two Content Security Policies.
 *
 * Public pages are built ahead of time, so there is no request from which to
 * give their inline scripts a one-time nonce. They allow 'unsafe-inline'.
 *
 * Private pages are rendered on every request. src/proxy.ts gives each one a
 * nonce, and only scripts that carry it, or that such a script loads, may run.
 * Inline styles stay allowed: a nonce would block style attributes.
 *
 * upgrade-insecure-requests is left out because Safari would apply it to
 * http://localhost and break `next start`.
 */
export const privatePaths = ["login", "portal", "admin", "investors", "files"] as const;

/** Every address except the private ones, for `headers()` in next.config.ts. */
export const publicSource = `/((?!(?:${privatePaths.join("|")})(?:/|$)).*)`;

function policy(scripts: string, isDev: boolean): string {
  return [
    "default-src 'self'",
    // React needs eval for its error messages in development only.
    `script-src 'self' ${scripts}${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "frame-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ");
}

export function publicContentSecurityPolicy(isDev: boolean): string {
  return policy("'unsafe-inline'", isDev);
}

export function privateContentSecurityPolicy(nonce: string, isDev: boolean): string {
  return policy(`'nonce-${nonce}' 'strict-dynamic'`, isDev);
}

/** Sent with every response. The policy is set apart, so each page has exactly one. */
export const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()",
  },
];
