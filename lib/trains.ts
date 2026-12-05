import type { Satellite } from './catalog/types';
import { DAY_MS } from './orbit/constants';
import { ommEpochMs } from './orbit/omm';
import { launchId } from './lately';

/** A Starlink launch still strung out in a line: its satellites one behind another, before they spread to their slots. */
export interface Train {
  launch: string;
  /** Catalog indices, in order along the orbit. */
  members: number[];
  /** The one in the middle, whose passes stand for the train's. */
  lead: number;
  /** How long the line is, degrees of orbit. */
  spanDeg: number;
}

/** Fewer than this and it is no longer much of a sight. */
const MIN_CARS = 8;
/** Longer than this (degrees along the orbit) and the line has broken up. */
const MAX_SPAN_DEG = 60;
/** Further apart than this in node, and they are no longer in one plane. */
const MAX_NODE_SPREAD_DEG = 4;

const mod360 = (d: number) => ((d % 360) + 360) % 360;

/** The shortest arc holding every angle, degrees. */
export function circularSpan(angles: readonly number[]): number {
  if (angles.length < 2) return 0;
  const sorted = angles.map(mod360).sort((a, b) => a - b);
  let gap = 360 - sorted.at(-1)! + sorted[0];
  for (let i = 1; i < sorted.length; i++) gap = Math.max(gap, sorted[i] - sorted[i - 1]);
  return 360 - gap;
}

/**
 * Starlink launches whose satellites still fly as a train at `t`: one plane,
 * bunched along the orbit. Positions along the orbit come from the mean
 * elements advanced at their mean motion, which is plenty to tell a line
 * from a spread.
 */
export function starlinkTrains(satellites: readonly Satellite[], t: number): Train[] {
  const byLaunch = new Map<string, Satellite[]>();
  for (const s of satellites) {
    if (s.category !== 'starlink') continue;
    const id = launchId(s.omm.OBJECT_ID);
    if (!id) continue;
    const group = byLaunch.get(id);
    if (group) group.push(s);
    else byLaunch.set(id, [s]);
  }

  const trains: Train[] = [];
  for (const [launch, group] of byLaunch) {
    if (group.length < MIN_CARS) continue;
    if (circularSpan(group.map((s) => s.omm.RA_OF_ASC_NODE)) > MAX_NODE_SPREAD_DEG) continue;
    const along = group.map((s) => {
      const days = (t - ommEpochMs(s.omm)) / DAY_MS;
      return { index: s.index, u: mod360(s.omm.ARG_OF_PERICENTER + s.omm.MEAN_ANOMALY + 360 * s.omm.MEAN_MOTION * days) };
    });
    const spanDeg = circularSpan(along.map((a) => a.u));
    if (spanDeg > MAX_SPAN_DEG) continue;
    // Order along the line, starting after the widest gap.
    const sorted = [...along].sort((a, b) => a.u - b.u);
    let cut = 0;
    let widest = 360 - sorted.at(-1)!.u + sorted[0].u;
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i].u - sorted[i - 1].u > widest) {
        widest = sorted[i].u - sorted[i - 1].u;
        cut = i;
      }
    }
    const members = [...sorted.slice(cut), ...sorted.slice(0, cut)].map((a) => a.index);
    trains.push({ launch, members, lead: members[Math.floor(members.length / 2)], spanDeg });
  }
  return trains;
}
