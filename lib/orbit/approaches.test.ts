import { describe, expect, it } from 'vitest';
import { approachCandidates, APPROACH_KM, closeApproaches, coarseKm, topSpeedKmS } from './approaches';
import { GOES_16, ISS_2008 } from './fixtures';
import { ommEpochMs, ommToSatrec } from './omm';

const start = ommEpochMs(ISS_2008.omm);
const shifted = (deg: number) => ({ ...ISS_2008.omm, MEAN_ANOMALY: ISS_2008.omm.MEAN_ANOMALY + deg });

describe('approachCandidates', () => {
  it('keeps objects whose heights overlap, and not the target itself', () => {
    const target = { index: 0, omm: ISS_2008.omm };
    const all = [target, { index: 1, omm: shifted(1) }, { index: 2, omm: GOES_16.omm }];
    expect(approachCandidates(target, all).map((s) => s.index)).toEqual([1]);
  });
});

describe('closeApproaches', () => {
  it('finds an object flying a few km behind on the same orbit, and not one far behind', () => {
    const target = ommToSatrec(ISS_2008.omm)!;
    // 0.1° of mean anomaly on a 6,720 km orbit: about 12 km apart; 1°: about 117 km.
    const near = { index: 1, satrec: ommToSatrec(shifted(0.1))! };
    const far = { index: 2, satrec: ommToSatrec(shifted(1))! };
    const found = closeApproaches(target, [near, far], start, 3 * 3_600_000);
    expect(found).toHaveLength(1);
    expect(found[0].index).toBe(1);
    expect(found[0].distanceKm).toBeGreaterThan(5);
    expect(found[0].distanceKm).toBeLessThan(APPROACH_KM);
  });

  it('finds a head-on crossing between samples it skips ahead through', () => {
    const target = ommToSatrec(ISS_2008.omm)!;
    // The same orbit flown the other way round, tipped through 120°: the two meet at the nodes at over 13 km/s.
    const crossing = { index: 1, satrec: ommToSatrec({ ...ISS_2008.omm, INCLINATION: ISS_2008.omm.INCLINATION + 120 })! };
    const found = closeApproaches(target, [crossing], start, 3_600_000);
    expect(found).toHaveLength(1);
    expect(found[0].distanceKm).toBeLessThan(APPROACH_KM);
  });

  it('looks closer at samples from fast pairs', () => {
    // Two low orbits head on: the floor of 300 km. Near escape speed through a low orbit, head on: more.
    expect(coarseKm(15.4)).toBe(300);
    expect(coarseKm(22)).toBeCloseTo(22 * 15 + APPROACH_KM, 6);
  });

  it('knows how fast an orbit can go', () => {
    // The station near 7.7 km/s; GOES in its circle at 3.07 km/s.
    expect(topSpeedKmS(ommToSatrec(ISS_2008.omm)!)).toBeCloseTo(7.7, 1);
    expect(topSpeedKmS(ommToSatrec(GOES_16.omm)!)).toBeCloseTo(3.07, 1);
  });

  it('reports progress as it goes', () => {
    const target = ommToSatrec(ISS_2008.omm)!;
    const others = Array.from({ length: 100 }, (_, i) => ({ index: i + 1, satrec: ommToSatrec(shifted(5 + i))! }));
    const seen: number[] = [];
    closeApproaches(target, others, start, 600_000, (done) => seen.push(done));
    expect(seen).toEqual([50, 100]);
  });
});
