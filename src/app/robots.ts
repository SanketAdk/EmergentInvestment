import type { MetadataRoute } from "next";
import { site } from "@/lib/site";

/**
 * It does not name the private areas: this file is the first place where
 * strangers look for them. Those pages ask not to be listed themselves.
 */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/" }, sitemap: `${site.url}/sitemap.xml` };
}
