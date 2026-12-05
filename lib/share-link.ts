import type { Observer } from './orbit/propagate';
import { DAY_MS } from './orbit/constants';

/** What a shared link can carry, besides the page itself. */
export interface SharedView {
  /** NORAD catalog number of the satellite to show. */
  sat?: number;
  /** The moment to show, ms since the epoch; absent means "now, live". */
  time?: number;
  /** Where to see it from. */
  observer?: Observer;
}

/** How far from now a shared time is honoured: beyond this the elements are too old or too young to mean much. */
export const SHARED_TIME_LIMIT_MS = 30 * DAY_MS;

const PARAMS = ['sat', 't', 'lat', 'lon'] as const;

/**
 * The address of a view, from the page's own address. Coordinates are
 * rounded to two decimals, about a kilometre: enough to predict passes, not
 * enough to point at a house. The time is written to the second, in UTC.
 */
export function shareUrl(href: string, view: SharedView): string {
  const url = new URL(href);
  for (const p of PARAMS) url.searchParams.delete(p);
  if (view.sat !== undefined) url.searchParams.set('sat', String(view.sat));
  if (view.time !== undefined)
    url.searchParams.set('t', new Date(Math.floor(view.time / 1000) * 1000).toISOString().replace('.000Z', 'Z'));
  if (view.observer) {
    url.searchParams.set('lat', view.observer.latDeg.toFixed(2));
    url.searchParams.set('lon', view.observer.lonDeg.toFixed(2));
  }
  return url.toString();
}

export interface ReadView extends SharedView {
  /** Parameters that were present but could not be used, for a message. */
  rejected: ('sat' | 't' | 'location')[];
}

/** The view a page address asks for. Anything malformed or out of range is left out and named in `rejected`. */
export function readSharedView(search: string, now: number): ReadView {
  const params = new URLSearchParams(search);
  const view: ReadView = { rejected: [] };

  const sat = params.get('sat');
  if (sat !== null) {
    const id = Number(sat);
    if (Number.isInteger(id) && id > 0) view.sat = id;
    else view.rejected.push('sat');
  }

  const t = params.get('t');
  if (t !== null) {
    // Only full ISO 8601 times in UTC, as shareUrl writes them; Date.parse alone accepts too much.
    const ms = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?Z$/.test(t) ? Date.parse(t) : NaN;
    if (Number.isFinite(ms) && Math.abs(ms - now) <= SHARED_TIME_LIMIT_MS) view.time = ms;
    else view.rejected.push('t');
  }

  const lat = params.get('lat');
  const lon = params.get('lon');
  if (lat !== null || lon !== null) {
    const la = Number(lat);
    const lo = Number(lon);
    const ok = lat !== '' && lon !== '' && lat !== null && lon !== null && Math.abs(la) <= 90 && Math.abs(lo) <= 180;
    if (ok && Number.isFinite(la) && Number.isFinite(lo)) view.observer = { latDeg: la, lonDeg: lo, altKm: 0 };
    else view.rejected.push('location');
  }
  return view;
}

/** The address without the one-time parts of a shared view (time and place), keeping the satellite. */
export function withoutSharedMoment(href: string): string {
  const url = new URL(href);
  for (const p of ['t', 'lat', 'lon']) url.searchParams.delete(p);
  return url.toString();
}

/** Whether two observers are the same place, to the precision a link carries. */
export function samePlace(a: Observer | null, b: Observer): boolean {
  return !!a && Math.abs(a.latDeg - b.latDeg) < 0.006 && Math.abs(a.lonDeg - b.lonDeg) < 0.006;
}
