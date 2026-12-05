import { after, NextResponse } from 'next/server';
import { catalogRefresh, getCatalog } from '@/lib/catalog/celestrak';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const catalog = await getCatalog();
    // An expired catalog is served at once; let its refresh finish after the response.
    const refreshing = catalogRefresh();
    if (refreshing) after(() => refreshing);
    return NextResponse.json(catalog, {
      headers: {
        // Let the CDN share one copy between visitors and keep serving it while it refreshes.
        'Cache-Control': 'public, max-age=600, s-maxage=7200, stale-while-revalidate=86400',
      },
    });
  } catch (err) {
    console.error('Catalog fetch failed', err);
    return NextResponse.json({ error: 'Satellite data is temporarily unavailable. Try again in a minute.' }, { status: 502 });
  }
}
