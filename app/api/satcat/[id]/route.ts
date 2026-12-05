import { NextResponse } from 'next/server';
import { getSatcat } from '@/lib/catalog/satcat-server';

export const dynamic = 'force-dynamic';

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d{1,9}$/.test(id) || Number(id) === 0) {
    return NextResponse.json({ error: 'Catalog number must be a positive integer.' }, { status: 400 });
  }
  try {
    const record = await getSatcat(Number(id));
    if (!record) return NextResponse.json({ error: 'No catalog entry for this object.' }, { status: 404 });
    return NextResponse.json(record, {
      headers: { 'Cache-Control': 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800' },
    });
  } catch (err) {
    console.error('SATCAT fetch failed', err);
    return NextResponse.json({ error: 'Catalog details are temporarily unavailable.' }, { status: 502 });
  }
}
