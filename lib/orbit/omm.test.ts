import { twoline2satrec } from 'satellite.js';
import { describe, expect, it } from 'vitest';
import { GOES_16, ISS_2008 } from './fixtures';
import { catalogField, ommEpoch, ommEpochMs, ommToSatrec, ommToTle, toOmm } from './omm';
import { stateAt } from './propagate';
import { tleChecksumValid } from './tle';

describe('toOmm', () => {
  it('accepts numbers sent as strings', () => {
    const raw = Object.fromEntries(Object.entries(ISS_2008.omm).map(([k, v]) => [k, String(v)]));
    expect(toOmm(raw)).toEqual(ISS_2008.omm);
  });

  it('rejects records SGP4 cannot use', () => {
    expect(toOmm({ ...ISS_2008.omm, ECCENTRICITY: 1.2 })).toBeNull();
    expect(toOmm({ ...ISS_2008.omm, MEAN_MOTION: 'n/a' })).toBeNull();
    expect(toOmm({ ...ISS_2008.omm, EPOCH: 'yesterday' })).toBeNull();
    expect(toOmm({ ...ISS_2008.omm, EPHEMERIS_TYPE: 2 })).toBeNull();
    expect(toOmm({ ...ISS_2008.omm, NORAD_CAT_ID: 0 })).toBeNull();
    expect(toOmm(null)).toBeNull();
  });

  it('names unnamed objects by catalog number', () => {
    expect(toOmm({ ...ISS_2008.omm, OBJECT_NAME: '' })?.OBJECT_NAME).toBe('NORAD 25544');
  });
});

describe('epochs', () => {
  it('keeps microseconds in the day of year', () => {
    const e = ommEpoch(ISS_2008.omm);
    expect(e.year).toBe(2008);
    expect(e.dayOfYear).toBeCloseTo(264.51782528, 10);
    expect(new Date(ommEpochMs(ISS_2008.omm)).toISOString()).toBe('2008-09-20T12:25:40.104Z');
  });

  it('accepts a trailing Z', () => {
    expect(ommEpochMs({ EPOCH: '2026-01-01T00:00:00Z' })).toBe(Date.UTC(2026, 0, 1));
  });
});

describe('catalogField', () => {
  it('writes five digits, then Alpha-5', () => {
    expect(catalogField(5)).toBe('00005');
    expect(catalogField(99_999)).toBe('99999');
    expect(catalogField(100_000)).toBe('A0000');
    expect(catalogField(101_283)).toBe('A1283');
    expect(catalogField(180_000)).toBe('J0000');
    expect(catalogField(339_999)).toBe('Z9999');
    expect(catalogField(340_000)).toBeNull();
  });
});

describe('ommToTle', () => {
  it('reproduces a CelesTrak TLE exactly', () => {
    expect(ommToTle(GOES_16.omm)).toEqual(GOES_16.tle);
  });

  it('writes valid lines that SGP4 reads back to the same orbit', () => {
    const [l1, l2] = ommToTle(ISS_2008.omm)!;
    expect(l1).toHaveLength(69);
    expect(l2).toHaveLength(69);
    expect(tleChecksumValid(l1) && tleChecksumValid(l2)).toBe(true);
    expect(l2).toBe(ISS_2008.tle[1]);

    const fromTle = twoline2satrec(...ISS_2008.tle);
    const fromOmm = ommToSatrec(ISS_2008.omm)!;
    const t = ommEpochMs(ISS_2008.omm) + 6 * 3_600_000;
    const a = stateAt(fromTle, t)!.r;
    const b = stateAt(fromOmm, t)!.r;
    expect(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])).toBeLessThan(0.01);
  });

  it('uses Alpha-5 for six-digit catalog numbers', () => {
    const [l1, l2] = ommToTle({ ...ISS_2008.omm, NORAD_CAT_ID: 101_283 })!;
    expect(l1.slice(2, 7)).toBe('A1283');
    expect(l2.slice(2, 7)).toBe('A1283');
  });

  it('gives up beyond Alpha-5', () => {
    expect(ommToTle({ ...ISS_2008.omm, NORAD_CAT_ID: 400_000 })).toBeNull();
  });
});
