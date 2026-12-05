import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/site';

/** The page is for everyone; the API only feeds it, and each call costs an upstream fetch. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: '/api/' },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
