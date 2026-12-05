const COMPASS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];

/** 16-point compass direction for an azimuth in degrees. */
export function compass(azimuthDeg: number): string {
  const i = Math.round((((azimuthDeg % 360) + 360) % 360) / 22.5) % 16;
  return COMPASS[i];
}

export function formatLat(deg: number, digits = 2): string {
  return `${Math.abs(deg).toFixed(digits)}° ${deg >= 0 ? 'N' : 'S'}`;
}

export function formatLon(deg: number, digits = 2): string {
  return `${Math.abs(deg).toFixed(digits)}° ${deg >= 0 ? 'E' : 'W'}`;
}

const intFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

export function formatInt(n: number): string {
  return intFormat.format(n);
}

/** Kilometres or statute miles. */
export type Units = 'km' | 'mi';
export const KM_PER_MILE = 1.609344;
/** Where road signs are in miles, distances default to miles. */
const MILE_REGIONS = new Set(['US', 'GB', 'LR', 'MM']);

/** The units a reader with this locale ("en-US", "en-GB", "fr") most likely thinks in. */
export function defaultUnits(locale: string): Units {
  let region: string | undefined;
  try {
    region = new Intl.Locale(locale).maximize().region;
  } catch {
    // An unparseable locale: kilometres, as most of the world.
  }
  return region && MILE_REGIONS.has(region) ? 'mi' : 'km';
}

/** A distance in kilometres, as a number in the reader's units. */
export function inUnits(km: number, units: Units): number {
  return units === 'mi' ? km / KM_PER_MILE : km;
}

/** A distance in the reader's units, with `digits` decimals: "408 km", "253 mi", "15.5 mi". */
export function formatDistance(km: number, units: Units, digits = 0): string {
  const n = inUnits(km, units);
  const text = digits ? n.toFixed(digits) : intFormat.format(n);
  return `${text} ${units}`;
}

/** A short distance, under a kilometre in metres or feet: an orbit fit's error. */
export function formatShortDistance(km: number, units: Units): string {
  if (km >= 1) return formatDistance(km, units);
  return units === 'mi' ? `${Math.round((km * 1000) / 0.3048)} ft` : `${Math.round(km * 1000)} m`;
}

/** An orbital speed: per second set large, per hour as the everyday figure. */
export function speedParts(kmS: number, units: Units): { value: string; unit: string; perHour: string } {
  const perS = inUnits(kmS, units);
  return {
    value: perS.toFixed(2),
    unit: `${units}/s`,
    perHour: `${intFormat.format(perS * 3600)} ${units === 'mi' ? 'mph' : 'km/h'}`,
  };
}

/** "4m 12s", "1h 03m", "2d 5h" */
export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(Math.abs(seconds)));
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}m`;
  return `${Math.floor(s / 86400)}d ${Math.floor((s % 86400) / 3600)}h`;
}

/** "in 12 min", "3 h ago" relative to `now`. */
export function formatRelative(ms: number, now: number): string {
  const diff = ms - now;
  const abs = Math.abs(diff);
  const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
  if (abs < 60_000) return rtf.format(Math.round(diff / 1000), 'second');
  if (abs < 3_600_000) return rtf.format(Math.round(diff / 60_000), 'minute');
  if (abs < 86_400_000) return rtf.format(Math.round(diff / 3_600_000), 'hour');
  return rtf.format(Math.round(diff / 86_400_000), 'day');
}

export function formatUtc(ms: number): string {
  return new Date(ms).toISOString().slice(0, 19).replace('T', ' ') + ' UTC';
}

/** Clock time, in `timeZone` if given, else the browser's own zone. */
export function formatLocalTime(ms: number, withSeconds = false, timeZone?: string): string {
  return new Date(ms).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    ...(withSeconds ? { second: '2-digit' } : {}),
    timeZone,
  });
}

/** "Sat, Dec 5", in `timeZone` if given, else the browser's own zone. */
export function formatLocalDay(ms: number, timeZone?: string): string {
  return new Date(ms).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', timeZone });
}

/** "Saturday 5 December", in the reader's own order. */
export function formatLongDay(ms: number): string {
  return new Date(ms).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
}

/**
 * Local clock time split into the figures and the day-half ("01:47:07" and
 * "AM"), so the figures can be set large and the AM or PM small. On 24-hour
 * locales `period` is empty.
 */
export function splitLocalTime(ms: number): { figures: string; period: string } {
  const parts = new Intl.DateTimeFormat([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(ms);
  const period = parts.find((p) => p.type === 'dayPeriod')?.value ?? '';
  const figures = parts
    .filter((p) => p.type !== 'dayPeriod')
    .map((p) => p.value)
    .join('')
    .trim();
  return { figures, period };
}
