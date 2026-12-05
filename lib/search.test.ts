import { describe, expect, it } from 'vitest';
import type { Satellite } from './catalog/types';
import { ISS_2008 } from './orbit/fixtures';
import { searchSatellites } from './search';

const sat = (index: number, noradId: number, name: string, objectId: string): Satellite => ({
  index,
  noradId,
  name,
  category: 'other',
  omm: { ...ISS_2008.omm, NORAD_CAT_ID: noradId, OBJECT_NAME: name, OBJECT_ID: objectId },
  supplemental: null,
});

const catalog = [
  sat(0, 25544, 'ISS (ZARYA)', '1998-067A'),
  sat(1, 20580, 'HST', '1990-037B'),
  sat(2, 44713, 'STARLINK-1007', '2019-074A'),
  sat(3, 101283, 'STARLINK-35001', '2026-150A'),
  sat(4, 36086, 'POISK', '2009-060A'),
  sat(5, 25545, 'ISSUE TEST', '1998-068A'),
];
const byNorad = new Map(catalog.map((s) => [s.noradId, s.index]));
const names = (q: string) => searchSatellites(catalog, byNorad, q).map((s) => s.name);

describe('searchSatellites', () => {
  it('offers featured satellites for an empty query', () => {
    expect(names('  ')).toEqual(['ISS (ZARYA)', 'HST']);
  });

  it('finds exact catalog numbers first, including six-digit ones', () => {
    expect(names('25544')[0]).toBe('ISS (ZARYA)');
    expect(names('101283')).toEqual(['STARLINK-35001']);
  });

  it('matches aliases, words and prefixes', () => {
    expect(names('hubble')).toEqual(['HST']);
    expect(names('zarya')).toEqual(['ISS (ZARYA)']);
    expect(names('iss')).toEqual(['ISS (ZARYA)', 'ISSUE TEST']);
    expect(names('STARLINK')).toEqual(['STARLINK-1007', 'STARLINK-35001']);
  });

  it('matches COSPAR IDs exactly or by launch with a dash', () => {
    expect(names('1990-037b')).toEqual(['HST']);
    expect(names('1998-06').sort()).toEqual(['ISS (ZARYA)', 'ISSUE TEST']);
    expect(names('2026')).toEqual([]);
  });

  it('caps the result count', () => {
    expect(searchSatellites(catalog, byNorad, 's', 2)).toHaveLength(2);
  });
});
