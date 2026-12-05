import type { Observer } from '@/lib/orbit/propagate';

/** A location kept by name, to switch to in one tap: home, a dark-sky site, a holiday. */
export interface SavedPlace extends Observer {
  name: string;
}

/** Enough for a menu of places; more is a sign of keeping them by accident. */
export const MAX_SAVED_PLACES = 8;
/** About a kilometre: two places closer than this are the same place. */
const SAME_DEG = 0.01;

/**
 * Within about a kilometre: longitude is taken round the date line (180° E
 * is 180° W) and shrinks toward the poles, where every meridian meets.
 */
export function samePlace(a: Observer, b: Observer): boolean {
  const dLon = Math.abs(((((a.lonDeg - b.lonDeg) % 360) + 540) % 360) - 180);
  const cosLat = Math.cos((((a.latDeg + b.latDeg) / 2) * Math.PI) / 180);
  return Math.abs(a.latDeg - b.latDeg) < SAME_DEG && dLon * cosLat < SAME_DEG;
}

/**
 * The list with `place` added first. A place already kept under the same
 * name or at the same spot is replaced, so saving again renames or moves it
 * rather than doubling it; past the limit, the oldest goes.
 */
export function withPlace(list: readonly SavedPlace[], place: SavedPlace): SavedPlace[] {
  const name = place.name.trim();
  if (!name) return [...list];
  const key = name.toLowerCase();
  const others = list.filter((p) => p.name.toLowerCase() !== key && !samePlace(p, place));
  return [{ ...place, name }, ...others].slice(0, MAX_SAVED_PLACES);
}

/** The saved place the observer is at, if any: to call the location by its name. */
export function placeAt(list: readonly SavedPlace[], observer: Observer | null): SavedPlace | undefined {
  return observer ? list.find((p) => samePlace(p, observer)) : undefined;
}
