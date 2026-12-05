import type { Satellite } from './catalog/types';
import { DAY_MS } from './orbit/constants';
import { predictPasses, type Pass } from './orbit/passes';
import type { Observer, SatRec } from './orbit/propagate';
import { starlinkTrains } from './trains';

/**
 * What most people go out to see: the two crewed stations and Hubble, by
 * catalog number. CelesTrak's stations group also holds cubesats released
 * from them, which are far too faint to see.
 */
const LANDMARKS = new Set([
  25544, // ISS (ZARYA)
  48274, // CSS (TIANHE), the Tiangong core module
  20580, // HST
]);

/** How far ahead the sightings list looks. */
export const SIGHTING_WINDOW_MS = DAY_MS;
/** How far ahead to look for the landmarks, so an empty night can say when the next one is. */
export const LANDMARK_LOOKAHEAD_MS = 5 * DAY_MS;

/** Two passes this close at their peaks, in time and bearing, are one object seen twice (a docked vehicle). */
const SAME_PEAK_MS = 60_000;
const SAME_PEAK_DEG = 10;

export interface Sighting {
  /** Index into the catalog. */
  index: number;
  pass: Pass;
  /** The brightest it gets while visible (estimated), where the object's brightness is known. */
  magnitude?: number;
}

/**
 * Why a sightings list computed from `start` no longer answers "what can I
 * see from now?", or null while it still does: the clock has been set before
 * it starts, or has run past its window, or every pass in it is over
 * (`ends`: when each listed pass stops being visible).
 */
export function staleReason(start: number, now: number, ends: readonly number[]): 'before' | 'after' | 'over' | null {
  if (now < start) return 'before';
  if (now >= start + SIGHTING_WINDOW_MS) return 'after';
  if (ends.length > 0 && ends.every((end) => end < now)) return 'over';
  return null;
}

/** The crewed stations and Hubble. */
export function isLandmark(sat: Pick<Satellite, 'noradId'>): boolean {
  return LANDMARKS.has(sat.noradId);
}

/** Whether a satellite is worth looking up for: the landmarks and CelesTrak's brightest objects. */
export function isNakedEyeCandidate(sat: Pick<Satellite, 'category' | 'noradId'>): boolean {
  return isLandmark(sat) || sat.category === 'bright';
}

/** The naked-eye passes of one satellite over the observer: sunlit against a dark sky. */
export function visiblePasses(satrec: SatRec, observer: Observer, startMs: number, durationMs = SIGHTING_WINDOW_MS): Pass[] {
  // A low orbit makes up to six passes a night over one place, and as many by day: leave room for all of them.
  const maxPasses = Math.ceil(durationMs / DAY_MS) * 16;
  return predictPasses(satrec, observer, startMs, durationMs, { maxPasses }).filter((p) => p.visibility === 'visible');
}

function bearingGap(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

/**
 * Sightings in the order they can be seen. Two objects flying together (a
 * docked vehicle, a rocket body near its payload) make one sighting: only
 * the first in catalog order is kept.
 */
export function orderSightings(sightings: Sighting[]): Sighting[] {
  const byIndex = [...sightings].sort((a, b) => a.index - b.index);
  const kept: Sighting[] = [];
  for (const s of byIndex) {
    const twin = kept.some(
      (k) =>
        Math.abs(k.pass.peak.time - s.pass.peak.time) < SAME_PEAK_MS &&
        bearingGap(k.pass.peak.azimuthDeg, s.pass.peak.azimuthDeg) < SAME_PEAK_DEG,
    );
    if (!twin) kept.push(s);
  }
  return kept.sort((a, b) => (a.pass.visibleFrom ?? a.pass.rise.time) - (b.pass.visibleFrom ?? b.pass.rise.time));
}

/**
 * The satellites whose passes the sightings list is reckoned from, the
 * stations and Hubble first: the naked-eye candidates, the ones the reader
 * has starred (by NORAD number), and a Starlink train followed through the
 * satellite in its middle (the rest fly the same path minutes either side).
 */
export function sightingCandidates(
  satellites: readonly Satellite[],
  start: number,
  starred: ReadonlySet<number> = new Set(),
): Satellite[] {
  const leads = new Set(starlinkTrains(satellites, start).map((t) => t.lead));
  return satellites
    .filter((s) => isNakedEyeCandidate(s) || starred.has(s.noradId) || leads.has(s.index))
    .sort((a, b) => Number(isLandmark(b)) - Number(isLandmark(a)));
}
