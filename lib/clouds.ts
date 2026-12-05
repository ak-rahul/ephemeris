/** Hourly cloud cover for one place: what share of the sky is covered, each hour. */
export interface CloudForecast {
  /** Start of each hour, ms since the epoch. */
  hours: number[];
  /** Percent of the sky covered, 0 to 100, for the hour starting at the same position. */
  cover: number[];
}

const HOUR_MS = 3_600_000;

/** Coordinates as the forecast is asked for them: a tenth of a degree, about 10 km, as coarse as the forecast grid. */
export function forecastPlace(latDeg: number, lonDeg: number): { lat: number; lon: number } {
  return { lat: Math.round(latDeg * 10) / 10, lon: Math.round(lonDeg * 10) / 10 };
}

/** Open-Meteo's answer, checked and reduced to what is used. Null if it is not the expected shape. */
export function toCloudForecast(raw: unknown): CloudForecast | null {
  const hourly = (raw as { hourly?: { time?: unknown; cloud_cover?: unknown } } | null)?.hourly;
  if (!hourly || !Array.isArray(hourly.time) || !Array.isArray(hourly.cloud_cover)) return null;
  if (hourly.time.length !== hourly.cloud_cover.length) return null;
  const hours: number[] = [];
  const cover: number[] = [];
  for (let i = 0; i < hourly.time.length; i++) {
    const t = hourly.time[i];
    const c = hourly.cloud_cover[i];
    if (typeof t !== 'number' || typeof c !== 'number' || !Number.isFinite(c)) continue;
    hours.push(t * 1000);
    cover.push(Math.max(0, Math.min(100, c)));
  }
  return hours.length ? { hours, cover } : null;
}

/** Cloud cover in the hour holding `ms`, or null outside the forecast. */
export function cloudCoverAt(forecast: CloudForecast | null, ms: number): number | null {
  if (!forecast) return null;
  const i = forecast.hours.findIndex((h) => ms >= h && ms < h + HOUR_MS);
  return i === -1 ? null : forecast.cover[i];
}

/** In words, for a pass: below a quarter the sky is clear enough, above three quarters it is likely hidden. */
export function cloudWords(cover: number): { label: string; level: 'clear' | 'some' | 'cloudy' } {
  if (cover < 25) return { label: 'clear', level: 'clear' };
  if (cover < 75) return { label: `${Math.round(cover)}% cloud`, level: 'some' };
  return { label: `${Math.round(cover)}% cloud, likely hidden`, level: 'cloudy' };
}
