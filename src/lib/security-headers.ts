import { mapFrame } from "./settings/map-link";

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

export const isPrivatePath = (path: string) =>
  privatePaths.some((area) => path === `/${area}` || path.startsWith(`/${area}/`));

/** Every address except the private ones, for `headers()` in next.config.ts. */
export const publicSource = `/((?!(?:${privatePaths.join("|")})(?:/|$)).*)`;

/** The one place images may come from besides this site: our public bucket. */
export function publicImagesAddress(supabaseUrl: string | undefined): string | undefined {
  if (!supabaseUrl || !URL.canParse(supabaseUrl)) return undefined;
  return `${new URL(supabaseUrl).origin}/storage/v1/object/public/public-images/`;
}

type Files = { read: string; upload: string };

/** Where /files sends the browser for an image, and where the owner's browser sends a new file. */
export function privateFilesAddress(supabaseUrl: string | undefined): Files | undefined {
  if (!supabaseUrl || !URL.canParse(supabaseUrl)) return undefined;
  const storage = `${new URL(supabaseUrl).origin}/storage/v1/object`;
  return {
    read: `${storage}/sign/private-files/`,
    upload: `${storage}/upload/sign/private-files/ ${storage}/upload/sign/private-pdfs/`,
  };
}

/** All that a public page may load images from: the public bucket, and research through /files. */
export function publicImageSources(supabaseUrl: string | undefined): string | undefined {
  const files = privateFilesAddress(supabaseUrl);
  return files && `${publicImagesAddress(supabaseUrl)} ${files.read}`;
}

/** Our own preview screens show these addresses in a frame, at phone and desktop width. */
export const frameSources = ["/admin/pages/:id/frame", "/admin/research/:id/frame", "/investors/research/:id/frame"] as const;
const editors = "/(?:admin/pages|admin/research|investors/research)/[^/]+";
const isFramed = (path: string) => new RegExp(`^${editors}/frame/?$`).test(path);
const isPreview = (path: string) => new RegExp(`^${editors}/preview/?$`).test(path);

type Allowed = { images?: string; uploads?: string; frames?: string; framed?: boolean };

function policy(scripts: string, isDev: boolean, allowed: Allowed = {}): string {
  return [
    "default-src 'self'",
    // React needs eval for its error messages in development only.
    `script-src 'self' ${scripts}${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data:${allowed.images ? ` ${allowed.images}` : ""}`,
    "font-src 'self'",
    `connect-src 'self'${allowed.uploads ? ` ${allowed.uploads}` : ""}`,
    "object-src 'none'",
    `frame-src ${allowed.frames ?? "'none'"}`,
    `frame-ancestors ${allowed.framed ? "'self'" : "'none'"}`,
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ");
}

export function publicContentSecurityPolicy(isDev: boolean, images?: string): string {
  // The map of the office, after a click. This exact address and nothing else of Google.
  return policy("'unsafe-inline'", isDev, { images, frames: mapFrame });
}

export function privateContentSecurityPolicy(
  nonce: string,
  isDev: boolean,
  path = "",
  files?: Files,
): string {
  // The owner adds files in both owner areas. Investors only look at images.
  const isOwners = /^\/(admin|investors)(\/|$)/.test(path);
  const showsImages = isOwners || /^\/portal(\/|$)/.test(path);
  return policy(`'nonce-${nonce}' 'strict-dynamic'`, isDev, {
    images: showsImages ? files?.read : undefined,
    uploads: isOwners ? files?.upload : undefined,
    frames: isPreview(path) ? "'self'" : undefined,
    framed: isFramed(path),
  });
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
