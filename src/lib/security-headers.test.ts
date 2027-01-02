import { describe, expect, it } from "vitest";
import { config } from "@/proxy";
import {
  privateContentSecurityPolicy,
  privateFilesAddress,
  privatePaths,
  publicContentSecurityPolicy,
  publicImagesAddress,
  publicImageSources,
  publicSource,
  securityHeaders,
} from "./security-headers";

const policies = {
  public: publicContentSecurityPolicy,
  private: (isDev: boolean) => privateContentSecurityPolicy("abc123", isDev),
};

const scriptsOf = (policy: string) =>
  policy.split("; ").find((part) => part.startsWith("script-src")) ?? "";

describe.each(Object.entries(policies))("the %s policy", (name, policy) => {
  it("allows eval in development only", () => {
    expect(policy(true)).toContain("'unsafe-eval'");
    expect(policy(false)).not.toContain("'unsafe-eval'");
  });

  it("allows nothing from other sites", () => {
    // The map of the office is the one exception, and only on public pages.
    const map = "frame-src https://www.google.com/maps/embed;";
    expect(policy(false).includes(map)).toBe(name === "public");
    expect(policy(false).replace(map, "")).not.toMatch(/https?:|\*|google/);
    expect(policy(false)).toContain("default-src 'self'");
    expect(policy(false)).toContain("frame-ancestors 'none'");
    expect(policy(false)).toContain("object-src 'none'");
  });
});

describe("security headers", () => {
  it("lets public pages load images, and nothing else, from two places in our storage", () => {
    const storage = "https://project.example.com/storage/v1/object";
    expect(publicImagesAddress("https://project.example.com")).toBe(
      `${storage}/public/public-images/`,
    );
    const sources = publicImageSources("https://project.example.com");
    const parts = publicContentSecurityPolicy(false, sources).split("; ");
    expect(parts.filter((part) => part.includes("project.example.com"))).toEqual([
      `img-src 'self' data: ${storage}/public/public-images/ ${storage}/sign/private-files/`,
    ]);
    expect(publicImageSources(undefined)).toBeUndefined();
    expect(publicImagesAddress(undefined)).toBeUndefined();
    expect(publicImagesAddress("nonsense")).toBeUndefined();
  });

  it("runs only scripts with the nonce on private pages", () => {
    const scripts = scriptsOf(policies.private(false));
    expect(scripts).toContain("'nonce-abc123'");
    expect(scripts).not.toContain("'unsafe-inline'");
  });

  it("lets only the preview hold a frame, and only its own page be in one", () => {
    const at = (path: string) => privateContentSecurityPolicy("abc123", false, path);
    for (const editor of ["/admin/pages", "/admin/research", "/investors/research"]) {
      expect(at(`${editor}/1/preview`)).toContain("frame-src 'self'; frame-ancestors 'none'");
      expect(at(`${editor}/1/frame`)).toContain("frame-src 'none'; frame-ancestors 'self'");
    }
    for (const path of ["/admin", "/admin/pages/1", "/admin/other/1/frame", "/admin/pages/1/frame/x", "/investors/1/frame", "/portal/research/1/frame", "/login", "/files/1"]) {
      expect(at(path), path).toContain("frame-src 'none'; frame-ancestors 'none'");
    }
  });

  it("lets only the owner areas send new files, and only the portal besides them show private images", () => {
    const files = privateFilesAddress("https://project.example.com");
    const at = (path: string) => privateContentSecurityPolicy("abc123", false, path, files);
    const storage = "https://project.example.com/storage/v1/object";
    for (const path of ["/admin", "/admin/pages/1", "/admin/pages/1/frame", "/investors", "/investors/research/1"]) {
      expect(at(path)).toContain(`img-src 'self' data: ${storage}/sign/private-files/;`);
      expect(at(path)).toContain(
        `connect-src 'self' ${storage}/upload/sign/private-files/ ${storage}/upload/sign/private-pdfs/;`,
      );
    }
    for (const path of ["/portal", "/portal/research/x"]) {
      expect(at(path)).toContain(`img-src 'self' data: ${storage}/sign/private-files/;`);
      expect(at(path)).toContain("connect-src 'self';");
    }
    for (const path of ["/login", "/files/1", "/administrator", "/investors-x", "/portals"]) {
      expect(at(path), path).not.toContain("project.example.com");
    }
    expect(privateFilesAddress(undefined)).toBeUndefined();
  });

  it("sends every header we promise", () => {
    expect(securityHeaders.map(({ key }) => key)).toEqual([
      "X-Frame-Options",
      "X-Content-Type-Options",
      "Referrer-Policy",
      "Permissions-Policy",
    ]);
  });

  it("gives every address one policy: from the proxy or from the config", () => {
    const anyCase = (path: string) => [...path].map((letter) => `[${letter}${letter.toUpperCase()}]`).join("");
    expect(config.matcher).toEqual([
      ...privatePaths.map((path) => `/${path}/:path*`),
      `/(${privatePaths.map(anyCase).join("|")})/:path*`,
    ]);
    const isPublic = (path: string) => new RegExp(`^${publicSource}$`).test(path);
    for (const path of privatePaths) {
      expect(isPublic(`/${path}`)).toBe(false);
      expect(isPublic(`/${path}/more`)).toBe(false);
      expect(isPublic(`/${path}-other`)).toBe(true);
    }
    expect(isPublic("/")).toBe(true);
    expect(isPublic("/research/login")).toBe(true);
  });
});
