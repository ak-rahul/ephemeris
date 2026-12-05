import type { Satellite } from './catalog/types';
import { DAY_MS } from './orbit/constants';
import { orbitalElements } from './orbit/elements';
import { ommEpochMs } from './orbit/omm';

/** A launch, from the international designator its objects share ("2026-245A", "2026-245B", ...). */
export interface Launch {
  /** "2026-245": year and the launch's number in it. */
  id: string;
  year: number;
  number: number;
  /** Catalog indices of its objects in orbit, in catalog order. */
  members: number[];
}

const DESIGNATOR = /^(\d{4})-(\d{3})[A-Z]{1,3}$/;

export function launchId(objectId: string): string | null {
  const m = DESIGNATOR.exec(objectId);
  return m ? `${m[1]}-${m[2]}` : null;
}

/** The most recent launches with objects still in the catalog, newest first. */
export function recentLaunches(satellites: readonly Satellite[], limit = 8): Launch[] {
  const byId = new Map<string, Launch>();
  for (const s of satellites) {
    const id = launchId(s.omm.OBJECT_ID);
    if (!id) continue;
    let launch = byId.get(id);
    if (!launch) {
      launch = { id, year: Number(id.slice(0, 4)), number: Number(id.slice(5)), members: [] };
      byId.set(id, launch);
    }
    launch.members.push(s.index);
  }
  return [...byId.values()].sort((a, b) => b.year - a.year || b.number - a.number).slice(0, limit);
}

/** An object low enough that the air is pulling it down. */
export interface Decaying {
  index: number;
  perigeeKm: number;
  apogeeKm: number;
  /** How fast its mean height is falling, km a day (positive is down). */
  dropKmPerDay: number;
}

/** Below this perigee, an orbit lasts weeks, not years. */
export const DECAY_PERIGEE_KM = 250;
/** Elements older than this say more about the past than about now. */
const FRESH_MS = 10 * DAY_MS;

/**
 * Objects whose perigee is under DECAY_PERIGEE_KM and whose orbits are
 * shrinking, lowest first: what will re-enter soonest. The fall rate comes
 * from the first derivative of mean motion in the elements (rev/day²,
 * halved as in the TLE field): a = (μ/n²)^⅓, so da/dt = −⅔ a ṅ/n.
 */
export function decaying(satellites: readonly Satellite[], now: number, limit = 12): Decaying[] {
  const out: Decaying[] = [];
  for (const s of satellites) {
    const el = orbitalElements(s.omm);
    if (el.perigeeKm >= DECAY_PERIGEE_KM || el.perigeeKm < 0) continue;
    const ndot = 2 * s.omm.MEAN_MOTION_DOT;
    if (!(ndot > 0)) continue;
    const epoch = ommEpochMs(s.omm);
    if (!(now - epoch < FRESH_MS)) continue;
    const dropKmPerDay = ((2 / 3) * el.semiMajorAxisKm * ndot) / s.omm.MEAN_MOTION;
    out.push({ index: s.index, perigeeKm: el.perigeeKm, apogeeKm: el.apogeeKm, dropKmPerDay });
  }
  return out.sort((a, b) => a.perigeeKm - b.perigeeKm).slice(0, limit);
}
