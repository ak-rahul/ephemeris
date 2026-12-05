import { propagate, type SatRec } from 'satellite.js';
import { orbitalElements } from './elements';
import type { Omm } from './omm';

/** The closest another object comes to the one searched for, in the window searched. */
export interface Approach {
  /** Catalog index of the other object. */
  index: number;
  time: number;
  distanceKm: number;
}

/** Report approaches closer than this. */
export const APPROACH_KM = 25;
/** Sampling step. */
const STEP_MS = 30_000;
/**
 * A sampled minimum below this is looked at closely: the true one may be far
 * smaller between samples. Raised for pairs fast enough to cover more than
 * this in half a step (see coarseKm).
 */
const COARSE_KM = 300;
/** Earth's gravitational parameter, km³/s², and radius, km, as SGP4 uses them (WGS-72). */
const MU = 398600.8;
const RE = 6378.135;

/**
 * The fastest an object goes, km/s: at its perigee, by vis-viva. Two
 * objects close on each other no faster than the sum of theirs.
 */
export function topSpeedKmS(satrec: SatRec): number {
  const a = satrec.a * RE;
  const rp = a * (1 - satrec.ecco);
  const v = Math.sqrt(MU * (2 / rp - 1 / a));
  // An escape-speed bound if the elements are odd.
  return Number.isFinite(v) && v > 0 ? v : 11.2;
}

/**
 * Objects whose range of heights overlaps the target's, within the
 * reporting distance: nothing else can come close. The cheap test that
 * keeps the search to hundreds or a few thousand objects, not the catalog.
 */
export function approachCandidates<T extends { index: number; omm: Omm }>(target: T, all: readonly T[]): T[] {
  const t = orbitalElements(target.omm);
  return all.filter((s) => {
    if (s.index === target.index) return false;
    const e = orbitalElements(s.omm);
    return e.perigeeKm - APPROACH_KM <= t.apogeeKm && e.apogeeKm + APPROACH_KM >= t.perigeeKm;
  });
}

function position(satrec: SatRec, ms: number, out: Float64Array, k: number): boolean {
  const pv = propagate(satrec, new Date(ms));
  const p = pv && pv.position;
  if (!p || !Number.isFinite(p.x)) return false;
  out[k] = p.x;
  out[k + 1] = p.y;
  out[k + 2] = p.z;
  return true;
}

const scratch = new Float64Array(6);
function distanceAt(a: SatRec, b: SatRec, ms: number): number {
  if (!position(a, ms, scratch, 0) || !position(b, ms, scratch, 3)) return Infinity;
  return Math.hypot(scratch[0] - scratch[3], scratch[1] - scratch[4], scratch[2] - scratch[5]);
}

/** The least distance between two objects in [lo, hi], by golden-section search; the distance has one minimum there. */
function refine(a: SatRec, b: SatRec, lo: number, hi: number): { time: number; distanceKm: number } {
  const g = (Math.sqrt(5) - 1) / 2;
  let x1 = hi - g * (hi - lo);
  let x2 = lo + g * (hi - lo);
  let f1 = distanceAt(a, b, x1);
  let f2 = distanceAt(a, b, x2);
  while (hi - lo > 50) {
    if (f1 < f2) {
      hi = x2;
      x2 = x1;
      f2 = f1;
      x1 = hi - g * (hi - lo);
      f1 = distanceAt(a, b, x1);
    } else {
      lo = x1;
      x1 = x2;
      f1 = f2;
      x2 = lo + g * (hi - lo);
      f2 = distanceAt(a, b, x2);
    }
  }
  return f1 < f2 ? { time: x1, distanceKm: f1 } : { time: x2, distanceKm: f2 };
}

/**
 * How close a sample must come for its minimum to be refined, for a pair that
 * closes at up to `closingKmS`. The true closest approach lies at most half a
 * step from the nearest sample, so a pair passing within APPROACH_KM is seen
 * within closing speed × half a step of that: 257 km for two low orbits head
 * on, more for an elliptical orbit dipping through theirs.
 */
export function coarseKm(closingKmS: number): number {
  return Math.max(COARSE_KM, (closingKmS * STEP_MS) / 2000 + APPROACH_KM);
}

/**
 * The closest approach of each other object to the target within
 * `durationMs` of `start`, for those coming within APPROACH_KM, closest
 * first. The target is sampled once; each other object is sampled every
 * 30 s, and every sampled minimum under 300 km (more for fast pairs) is
 * refined to the true one. Samples that cannot be under that, given how far apart the two were at
 * the last one and how fast they can close, are not taken.
 */
export function closeApproaches(
  target: SatRec,
  others: readonly { index: number; satrec: SatRec }[],
  start: number,
  durationMs: number,
  onProgress?: (done: number) => void,
): Approach[] {
  const steps = Math.floor(durationMs / STEP_MS) + 1;
  const mine = new Float64Array(steps * 3);
  const ok = new Uint8Array(steps);
  for (let i = 0; i < steps; i++) ok[i] = position(target, start + i * STEP_MS, mine, i * 3) ? 1 : 0;

  const theirs = new Float64Array(3);
  const d = new Float64Array(steps);
  const found: Approach[] = [];
  const myTop = topSpeedKmS(target);
  others.forEach((other, n) => {
    // Far apart, the two cannot come within the coarse distance for a while: those samples are skipped,
    // as each would only be found too far. Most pairs are thousands of kilometres apart most of the time.
    const closingKmS = myTop + topSpeedKmS(other.satrec);
    const closing = closingKmS * (STEP_MS / 1000);
    const coarse = coarseKm(closingKmS);
    for (let i = 0; i < steps;) {
      if (!ok[i] || !position(other.satrec, start + i * STEP_MS, theirs, 0)) {
        d[i++] = Infinity;
        continue;
      }
      const k = i * 3;
      const at = Math.hypot(mine[k] - theirs[0], mine[k + 1] - theirs[1], mine[k + 2] - theirs[2]);
      d[i] = at;
      const skip = Math.max(1, Math.floor((at - coarse) / closing));
      for (let j = 1; j < skip && i + j < steps; j++) d[i + j] = Infinity;
      i += skip;
    }
    let best: Approach | null = null;
    for (let i = 0; i < steps; i++) {
      if (d[i] > coarse) continue;
      if ((i > 0 && d[i - 1] < d[i]) || (i < steps - 1 && d[i + 1] < d[i])) continue;
      const lo = start + Math.max(0, i - 1) * STEP_MS;
      const hi = start + Math.min(steps - 1, i + 1) * STEP_MS;
      const r = refine(target, other.satrec, lo, hi);
      if (r.distanceKm < APPROACH_KM && (!best || r.distanceKm < best.distanceKm)) best = { index: other.index, ...r };
    }
    if (best) found.push(best);
    if (onProgress && n % 50 === 49) onProgress(n + 1);
  });
  return found.sort((a, b) => a.distanceKm - b.distanceKm);
}
