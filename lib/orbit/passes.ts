import { EARTH_RADIUS_KM } from './constants';
import { lookAnglesFromEci, gmstAt, stateAt, type Observer, type SatRec } from './propagate';
import { isInEarthShadow, sunDirectionEci, sunPositionEciKm } from './sun';

export interface PassPoint {
  time: number;
  azimuthDeg: number;
  elevationDeg: number;
}

export type PassVisibility =
  /** Satellite sunlit against a dark sky at some point: naked-eye visible. */
  | 'visible'
  /** Sky too bright at the observer. */
  | 'daylight'
  /** Dark sky but the satellite is in Earth's shadow the whole time. */
  | 'eclipsed';

export interface Pass {
  rise: PassPoint;
  peak: PassPoint & { rangeKm: number };
  set: PassPoint;
  durationS: number;
  visibility: PassVisibility;
  /** Portion of the pass that is naked-eye visible, if any. */
  visibleFrom?: number;
  visibleUntil?: number;
  /** Already above the horizon when the search window opened. */
  inProgressAtStart: boolean;
  /** Still above the horizon when the search window closed (e.g. GEO). */
  continuesAfterEnd: boolean;
}

export interface PassOptions {
  /** Only report passes whose peak reaches this elevation. Default 10 deg. */
  minPeakDeg?: number;
  /** Coarse search step. Default 30 s, short enough to catch any LEO pass. */
  stepS?: number;
  maxPasses?: number;
}

/** Civil twilight: the sky is dark enough to see satellites below this. */
export const SUN_DARK_DEG = -6;

function look(satrec: SatRec, observer: Observer, t: number) {
  const s = stateAt(satrec, t);
  if (!s) return null;
  return { state: s, ...lookAnglesFromEci(observer, s.r, gmstAt(t)) };
}

function elevation(satrec: SatRec, observer: Observer, t: number): number {
  return look(satrec, observer, t)?.elevationDeg ?? -90;
}

function point(satrec: SatRec, observer: Observer, t: number): PassPoint {
  const l = look(satrec, observer, t);
  return { time: t, azimuthDeg: l?.azimuthDeg ?? 0, elevationDeg: l?.elevationDeg ?? -90 };
}

/** Find the horizon crossing between a (below) and b (above), or vice versa, to 1 s. */
function bisectHorizon(satrec: SatRec, observer: Observer, a: number, b: number): number {
  const aboveAtA = elevation(satrec, observer, a) >= 0;
  while (b - a > 1000) {
    const m = (a + b) / 2;
    if (elevation(satrec, observer, m) >= 0 === aboveAtA) a = m;
    else b = m;
  }
  return (a + b) / 2;
}

/** Golden-section search for maximum elevation in [a, b]. */
function refinePeak(satrec: SatRec, observer: Observer, a: number, b: number): number {
  const phi = (Math.sqrt(5) - 1) / 2;
  let c = b - phi * (b - a);
  let d = a + phi * (b - a);
  let fc = elevation(satrec, observer, c);
  let fd = elevation(satrec, observer, d);
  while (b - a > 500) {
    if (fc > fd) {
      b = d;
      d = c;
      fd = fc;
      c = b - phi * (b - a);
      fc = elevation(satrec, observer, c);
    } else {
      a = c;
      c = d;
      fc = fd;
      d = a + phi * (b - a);
      fd = elevation(satrec, observer, d);
    }
  }
  return (a + b) / 2;
}

export function sunElevationDeg(observer: Observer, t: number): number {
  return lookAnglesFromEci(observer, sunPositionEciKm(t), gmstAt(t)).elevationDeg;
}

function classifyVisibility(
  satrec: SatRec,
  observer: Observer,
  rise: number,
  set: number,
  peak: number,
): Pick<Pass, 'visibility' | 'visibleFrom' | 'visibleUntil'> {
  const step = Math.max(10_000, (set - rise) / 2000);
  let visibleFrom: number | undefined;
  let visibleUntil: number | undefined;

  for (let t = rise; t <= set; t += step) {
    if (sunElevationDeg(observer, t) > SUN_DARK_DEG) continue;
    const s = stateAt(satrec, t);
    if (!s || isInEarthShadow(s.r, sunDirectionEci(t), EARTH_RADIUS_KM)) continue;
    visibleFrom ??= t;
    visibleUntil = t;
  }

  if (visibleFrom !== undefined) return { visibility: 'visible', visibleFrom, visibleUntil };
  return { visibility: sunElevationDeg(observer, peak) > SUN_DARK_DEG ? 'daylight' : 'eclipsed' };
}

/**
 * Predict passes of a satellite over an observer. Rise and set are the
 * moments the satellite crosses the geometric horizon (0 deg); passes whose
 * peak stays below `minPeakDeg` are skipped.
 */
export function predictPasses(
  satrec: SatRec,
  observer: Observer,
  startMs: number,
  durationMs: number,
  { minPeakDeg = 10, stepS = 30, maxPasses = 50 }: PassOptions = {},
): Pass[] {
  const step = stepS * 1000;
  const end = startMs + durationMs;
  const passes: Pass[] = [];

  let prevT = startMs;
  let prevEl = elevation(satrec, observer, startMs);
  let riseT: number | null = prevEl >= 0 ? startMs : null;
  let bestT = startMs;
  let bestEl = prevEl;

  const close = (setT: number, continuesAfterEnd: boolean) => {
    if (riseT === null) return;
    const lo = Math.max(riseT, bestT - step);
    const hi = Math.min(setT, bestT + step);
    const peakT = refinePeak(satrec, observer, lo, hi);
    const peakLook = look(satrec, observer, peakT);
    if (peakLook && peakLook.elevationDeg >= minPeakDeg) {
      passes.push({
        rise: point(satrec, observer, riseT),
        peak: {
          time: peakT,
          azimuthDeg: peakLook.azimuthDeg,
          elevationDeg: peakLook.elevationDeg,
          rangeKm: peakLook.rangeKm,
        },
        set: point(satrec, observer, setT),
        durationS: (setT - riseT) / 1000,
        inProgressAtStart: riseT === startMs,
        continuesAfterEnd,
        ...classifyVisibility(satrec, observer, riseT, setT, peakT),
      });
    }
    riseT = null;
  };

  for (let t = startMs + step; t <= end && passes.length < maxPasses; t += step) {
    const el = elevation(satrec, observer, t);

    if (riseT === null && prevEl < 0 && el >= 0) {
      riseT = bisectHorizon(satrec, observer, prevT, t);
      bestT = t;
      bestEl = el;
    } else if (riseT !== null) {
      if (el > bestEl) {
        bestEl = el;
        bestT = t;
      }
      if (el < 0) close(bisectHorizon(satrec, observer, prevT, t), false);
    }

    prevT = t;
    prevEl = el;
  }

  if (riseT !== null && passes.length < maxPasses) close(Math.min(prevT, end), true);
  return passes;
}

export interface TrackPoint extends PassPoint {
  /** Satellite in sunlight. */
  sunlit: boolean;
  /** Sunlit against a dark sky at the observer: can be seen with the naked eye. */
  visible: boolean;
}

/** The pass's path across the sky, sampled evenly from rise to set, for drawing a sky chart. */
export function passTrack(satrec: SatRec, observer: Observer, pass: Pass, samples = 72): TrackPoint[] {
  const out: TrackPoint[] = [];
  const span = pass.set.time - pass.rise.time;
  for (let i = 0; i <= samples; i++) {
    const t = pass.rise.time + (span * i) / samples;
    const l = look(satrec, observer, t);
    if (!l) continue;
    const sunlit = !isInEarthShadow(l.state.r, sunDirectionEci(t), EARTH_RADIUS_KM);
    out.push({
      time: t,
      azimuthDeg: l.azimuthDeg,
      elevationDeg: Math.max(0, l.elevationDeg),
      sunlit,
      visible: sunlit && sunElevationDeg(observer, t) <= SUN_DARK_DEG,
    });
  }
  return out;
}

/** The first pass that can still be seen by eye at `now`: one under way, or the next to come. */
export function nextSighting(passes: readonly Pass[], now: number): Pass | undefined {
  return passes.find((p) => p.visibility === 'visible' && (p.visibleUntil ?? p.set.time) > now);
}
