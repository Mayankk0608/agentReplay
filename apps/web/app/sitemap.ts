import type { MetadataRoute } from "next";
import { topics } from "./_lib/catalog";
import { siteOrigin } from "./_lib/metadata";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["/", "/docs", ...Object.keys(topics).map((topic) => `/${topic}`)].map(
    (path) => ({ url: new URL(path, siteOrigin).href }),
  );
}
