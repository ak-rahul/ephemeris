import type { Observer } from './orbit/propagate';

/** The time zone this browser shows times in. */
export function browserZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

function isZone(zone: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

/**
 * The IANA time zone at a location ("Europe/London"; "Etc/GMT+5" at sea).
 * The lookup table (about 70 kB) is downloaded only once a location is set.
 * Falls back to the browser's own zone if it cannot be loaded.
 */
export async function zoneAt(observer: Observer): Promise<string> {
  try {
    const { default: lookup } = await import('@photostructure/tz-lookup');
    const zone = lookup(observer.latDeg, observer.lonDeg);
    return isZone(zone) ? zone : browserZone();
  } catch {
    return browserZone();
  }
}

/** UTC offset of a zone at an instant, in minutes east of Greenwich. */
export function zoneOffsetMinutes(zone: string, ms: number): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: zone,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
  }).formatToParts(ms);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'));
  return Math.round((asUtc - Math.floor(ms / 60_000) * 60_000) / 60_000);
}

/**
 * The zone pass times should be shown in, or undefined for the browser's own
 * zone: only when the location's clock differs from this browser's at `ms`.
 */
export function displayZone(zone: string | null, ms: number): string | undefined {
  if (!zone) return undefined;
  return zoneOffsetMinutes(zone, ms) === zoneOffsetMinutes(browserZone(), ms) ? undefined : zone;
}

/** A short name for a zone at an instant: "GMT", "CET", "GMT+5:30". */
export function zoneAbbreviation(zone: string, ms: number): string {
  return (
    new Intl.DateTimeFormat('en-GB', { timeZone: zone, timeZoneName: 'short' })
      .formatToParts(ms)
      .find((p) => p.type === 'timeZoneName')?.value ?? zone
  );
}
