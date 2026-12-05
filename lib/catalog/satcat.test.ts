import { describe, expect, it } from 'vitest';
import { sizeFromRcs, toSatcatRecord } from './satcat';

describe('toSatcatRecord', () => {
  it('reads a CelesTrak SATCAT record', () => {
    const r = toSatcatRecord({
      OBJECT_NAME: 'ISS (ZARYA)',
      OBJECT_ID: '1998-067A',
      NORAD_CAT_ID: 25544,
      OBJECT_TYPE: 'PAY',
      OPS_STATUS_CODE: '+',
      OWNER: 'ISS',
      LAUNCH_DATE: '1998-11-20',
      LAUNCH_SITE: 'TYMSC',
      DECAY_DATE: '',
      RCS: 399.0524,
    });
    expect(r).toMatchObject({ noradId: 25544, objectType: 'PAY', launchDate: '1998-11-20', decayDate: null, rcsM2: 399.0524 });
  });

  it('copes with missing fields and rejects junk', () => {
    expect(toSatcatRecord({ NORAD_CAT_ID: '101283', RCS: null })).toMatchObject({
      noradId: 101283,
      objectType: 'UNK',
      opsStatus: '?',
      rcsM2: null,
    });
    expect(toSatcatRecord({ NORAD_CAT_ID: 'x' })).toBeNull();
    expect(toSatcatRecord('nope')).toBeNull();
  });
});

describe('sizeFromRcs', () => {
  it('bins radar cross-sections', () => {
    expect(sizeFromRcs(null)).toBeNull();
    expect(sizeFromRcs(0.05)).toMatch(/^Small/);
    expect(sizeFromRcs(0.5)).toMatch(/^Medium/);
    expect(sizeFromRcs(399)).toBe('Large (RCS 399 m²)');
  });
});
