import { describe, expect, it } from 'vitest';
import { ISS_2008 } from './orbit/fixtures';
import { ommToSatrec } from './orbit/omm';
import { DAY_MS } from './orbit/constants';
import type { Pass } from './orbit/passes';
import { isLandmark, isNakedEyeCandidate, orderSightings, staleReason, visiblePasses, type Sighting } from './tonight';

function pass(peakTime: number, peakAz: number, visibleFrom = peakTime - 120_000): Pass {
  const p = (time: number, azimuthDeg: number) => ({ time, azimuthDeg, elevationDeg: 0 });
  return {
    rise: p(peakTime - 300_000, peakAz - 90),
    peak: { ...p(peakTime, peakAz), elevationDeg: 60, rangeKm: 500 },
    set: p(peakTime + 300_000, peakAz + 90),
    durationS: 600,
    visibility: 'visible',
    visibleFrom,
    visibleUntil: peakTime + 120_000,
    inProgressAtStart: false,
    continuesAfterEnd: false,
  };
}

describe('candidates', () => {
  it('takes the ISS, Tiangong, Hubble and bright objects, and nothing else', () => {
    expect(isNakedEyeCandidate({ category: 'stations', noradId: 25544 })).toBe(true);
    expect(isNakedEyeCandidate({ category: 'stations', noradId: 48274 })).toBe(true);
    expect(isNakedEyeCandidate({ category: 'science', noradId: 20580 })).toBe(true);
    expect(isNakedEyeCandidate({ category: 'bright', noradId: 12345 })).toBe(true);
    expect(isNakedEyeCandidate({ category: 'starlink', noradId: 44000 })).toBe(false);
  });

  it('leaves out cubesats filed with the stations', () => {
    expect(isNakedEyeCandidate({ category: 'stations', noradId: 99999 })).toBe(false);
    expect(isLandmark({ noradId: 99999 })).toBe(false);
  });
});

describe('orderSightings', () => {
  const t = Date.UTC(2026, 11, 5, 18);

  it('lists sightings by when they can first be seen', () => {
    const out = orderSightings([
      { index: 3, pass: pass(t + 3_600_000, 100) },
      { index: 7, pass: pass(t, 200) },
    ]);
    expect(out.map((s) => s.index)).toEqual([7, 3]);
  });

  it('folds a docked vehicle into its station, keeping the station', () => {
    const sightings: Sighting[] = [
      { index: 5, pass: pass(t + 20_000, 182) }, // a Soyuz docked to the ISS
      { index: 0, pass: pass(t, 180) }, // the ISS
      { index: 9, pass: pass(t + 20_000, 20) }, // something else at the same moment, elsewhere in the sky
    ];
    expect(orderSightings(sightings).map((s) => s.index)).toEqual([0, 9]);
  });

  it('keeps the same object on separate passes', () => {
    expect(
      orderSightings([
        { index: 0, pass: pass(t, 180) },
        { index: 0, pass: pass(t + 5_400_000, 180) },
      ]),
    ).toHaveLength(2);
  });
});

describe('visiblePasses', () => {
  it('searches the whole window, however many daylight passes come first', () => {
    const satrec = ommToSatrec(ISS_2008.omm)!;
    const start = Date.UTC(2008, 8, 20, 12);
    const observer = { latDeg: 51.48, lonDeg: 0, altKm: 0 };
    const week = visiblePasses(satrec, observer, start, 5 * DAY_MS);
    const lastDay = visiblePasses(satrec, observer, start + 4 * DAY_MS, DAY_MS);
    expect(lastDay.length).toBeGreaterThan(0);
    expect(week.at(-1)?.rise.time).toBe(lastDay.at(-1)?.rise.time);
  });

  it('returns only passes sunlit against a dark sky', () => {
    const satrec = ommToSatrec(ISS_2008.omm)!;
    // Epoch day of the 2008 element set, from Greenwich.
    const start = Date.UTC(2008, 8, 20, 12);
    const all = visiblePasses(satrec, { latDeg: 51.48, lonDeg: 0, altKm: 0 }, start, 2 * DAY_MS);
    expect(all.length).toBeGreaterThan(0);
    for (const p of all) {
      expect(p.visibility).toBe('visible');
      expect(p.visibleFrom).toBeGreaterThanOrEqual(p.rise.time);
      expect(p.visibleUntil).toBeLessThanOrEqual(p.set.time);
    }
  });
});

describe('staleReason', () => {
  const start = Date.UTC(2026, 11, 5, 18, 0);
  const ends = [start + 2 * 3_600_000, start + 5 * 3_600_000];

  it('is null while the clock is inside the window and a pass is still to come', () => {
    expect(staleReason(start, start, ends)).toBeNull();
    expect(staleReason(start, start + 3 * 3_600_000, ends)).toBeNull();
  });

  it('notices the clock set before the list starts', () => {
    expect(staleReason(start, start - 60_000, ends)).toBe('before');
  });

  it('notices the clock run past the window', () => {
    expect(staleReason(start, start + DAY_MS, ends)).toBe('after');
    expect(staleReason(start, start + DAY_MS, [])).toBe('after');
  });

  it('notices when every pass is over', () => {
    expect(staleReason(start, start + 6 * 3_600_000, ends)).toBe('over');
  });

  it('does not call an empty night over', () => {
    expect(staleReason(start, start + 6 * 3_600_000, [])).toBeNull();
  });
});
