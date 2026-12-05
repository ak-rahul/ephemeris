/**
 * The site's own address, for absolute links: Open Graph images, the
 * sitemap. Set NEXT_PUBLIC_SITE_URL in production; on Vercel the project's
 * production address is used when it is not set.
 */
export const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'http://localhost:3000');
