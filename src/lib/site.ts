const FALLBACK_SITE_URL = "https://atelier-murex-beta.vercel.app";

function resolveSiteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (explicit) return explicit.replace(/\/+$/, "");

  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (vercel) return `https://${vercel.replace(/^https?:\/\//, "").replace(/\/+$/, "")}`;

  return FALLBACK_SITE_URL;
}

/** Canonical public origin used for metadata, robots and sitemap. */
export const SITE_URL = resolveSiteUrl();
