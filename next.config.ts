import type { NextConfig } from "next";
import {
  frameSources,
  publicContentSecurityPolicy,
  publicImageSources,
  publicSource,
  securityHeaders,
} from "./src/lib/security-headers";

const nextConfig: NextConfig = {
  // Off on purpose. See "Cache Components" in section 9 of docs/SPEC.md.
  cacheComponents: false,
  poweredByHeader: false,
  // In development Next.js prints the arguments of server actions, and ours
  // include passwords.
  logging: { serverFunctions: false },
  // They load files of their own, and run as they are.
  serverExternalPackages: ["harfbuzzjs", "@cantoo/pdf-lib"],
  // The letters for the mark on a copy. Without this line a host that ships only
  // the traced files, as Vercel does, would leave the font out.
  outputFileTracingIncludes: {
    // The brackets of "[id]" would be read as a pattern.
    "/files/*": ["./src/lib/pdf-copies/font/*"],
    "/investors/research/**": ["./src/lib/pdf-copies/font/*"],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      { source: "/(.*)", headers: securityHeaders },
      // The later value wins. These pages are shown in a frame by our own previews.
      ...frameSources.map((source) => ({
        source,
        headers: [{ key: "X-Frame-Options", value: "SAMEORIGIN" }],
      })),
      // src/proxy.ts sets the policy of the private areas.
      {
        source: publicSource,
        headers: [
          {
            key: "Content-Security-Policy",
            // Read when building. Without SUPABASE_URL then, public images are blocked.
            value: publicContentSecurityPolicy(
              process.env.NODE_ENV === "development",
              publicImageSources(process.env.SUPABASE_URL),
            ),
          },
        ],
      },
    ];
  },
};

export default nextConfig;
