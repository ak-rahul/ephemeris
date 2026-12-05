import { NextResponse } from 'next/server';
import { forecastPlace, toCloudForecast } from '@/lib/clouds';

/**
 * Hourly cloud cover for the next three days, from Open-Meteo (free, no key),
 * fetched here so the page itself talks only to its own origin. Asked only
 * when the reader turns the forecast on; the place is rounded to a tenth of a
 * degree first.
 */
export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const lat = Number(params.get('lat'));
  const lon = Number(params.get('lon'));
  if (!params.get('lat') || !params.get('lon') || !(Math.abs(lat) <= 90) || !(Math.abs(lon) <= 180)) {
    return NextResponse.json({ error: 'lat and lon are required.' }, { status: 400 });
  }
  const place = forecastPlace(lat, lon);
  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.search = new URLSearchParams({
    latitude: String(place.lat),
    longitude: String(place.lon),
    hourly: 'cloud_cover',
    forecast_days: '3',
    past_days: '1',
    timeformat: 'unixtime',
  }).toString();
  try {
    const res = await fetch(url, { next: { revalidate: 1800 }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const forecast = toCloudForecast(await res.json());
    if (!forecast) throw new Error('Unexpected answer');
    return NextResponse.json(forecast, {
      headers: { 'Cache-Control': 'public, max-age=1800, stale-while-revalidate=3600' },
    });
  } catch (err) {
    console.error('Cloud forecast failed', err);
    return NextResponse.json({ error: 'The cloud forecast is unavailable.' }, { status: 502 });
  }
}
