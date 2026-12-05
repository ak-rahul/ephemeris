import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/site';

/** One page: everything else is a view of it (?sat=, ?t=), not a page of its own. */
export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: SITE_URL, changeFrequency: 'daily', priority: 1 }];
}
