import type { Metadata } from "next";

export const siteOrigin = new URL(
  process.env.AGENTREPLAY_SITE_URL ?? "http://localhost:3000",
);

export function publicMetadata(
  title: string,
  description: string,
  path: string,
): Metadata {
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { title, description, url: path, type: "website" },
  };
}
