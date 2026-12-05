import { describe, expect, it } from 'vitest';
import { approachCandidates, APPROACH_KM, closeApproaches } from './approaches';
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

  it('reports progress as it goes', () => {
    const target = ommToSatrec(ISS_2008.omm)!;
    const others = Array.from({ length: 100 }, (_, i) => ({ index: i + 1, satrec: ommToSatrec(shifted(5 + i))! }));
    const seen: number[] = [];
    closeApproaches(target, others, start, 600_000, (done) => seen.push(done));
    expect(seen).toEqual([50, 100]);
  });
});
