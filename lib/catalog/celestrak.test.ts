import { describe, expect, it } from 'vitest';
import { GOES_16, ISS_2008 } from '@/lib/orbit/fixtures';
import type { Omm } from '@/lib/orbit/omm';
import { catalogSources, failedCategories, mergeCatalog, parseSource, type SourceData } from './celestrak';
import { CATEGORIES } from './groups';
import { decodeCatalog } from './wire';

const at = Date.UTC(2026, 11, 4);
const gp = (name: string) => ({ kind: 'gp' as const, name });
const sup = (name: string) => ({ kind: 'sup' as const, name });

function source(records: Omm[], supplemental = new Map()): SourceData {
  return { records, supplemental, at };
}

const starlink = (id: number, epoch = '2026-12-04T00:00:00.000000'): Omm => ({
  ...ISS_2008.omm,
  OBJECT_NAME: `STARLINK-${id}`,
  NORAD_CAT_ID: id,
  EPOCH: epoch,
});

describe('parseSource', () => {
  it('keeps valid OMM records and supplemental fit details', () => {
    const text = JSON.stringify([{ ...starlink(101_283), DATA_SOURCE: 'SpaceX-E', RMS: '0.512' }, { nonsense: true }]);
    const d = parseSource(sup('starlink'), text, at);
    expect(d.records.map((r) => r.NORAD_CAT_ID)).toEqual([101_283]);
    expect(d.supplemental.get(101_283)).toEqual({ source: 'SpaceX-E', rmsKm: 0.512 });
  });

  it('rejects CelesTrak plain-text answers so they never replace cached data', () => {
    expect(() => parseSource(gp('starlink'), 'GP data has not updated since your last successful download.', at)).toThrow(
      /has not updated/,
    );
    expect(() => parseSource(gp('x'), 'Invalid query: "GROUP=x" not found', at)).toThrow(/Invalid query/);
    expect(() => parseSource(gp('x'), '[]', at)).toThrow(/no usable/);
    expect(() => parseSource(gp('x'), '{}', at)).toThrow(/array/);
  });
});

describe('catalogSources', () => {
  it('lists every group and supplemental file once', () => {
    const keys = catalogSources().map((s) => `${s.kind}:${s.name}`);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toContain('gp:active');
    expect(keys).toContain('sup:starlink');
  });
});

describe('failedCategories', () => {
  it('names each category that lost a GP group, once and in display order', () => {
    expect(failedCategories([gp('starlink'), gp('galileo'), gp('gps-ops')])).toEqual(['Navigation', 'Starlink']);
  });

  it('ignores supplemental files, whose categories still load from public elements', () => {
    expect(failedCategories([sup('starlink'), sup('iss')])).toEqual([]);
  });
});

describe('mergeCatalog', () => {
  const index = (id: string) => CATEGORIES.findIndex((c) => c.id === id);

  it('assigns each satellite to its highest-priority category once', () => {
    const data = new Map([
      ['gp:stations', source([ISS_2008.omm])],
      ['gp:geo', source([GOES_16.omm])],
      ['gp:active', source([ISS_2008.omm, GOES_16.omm, starlink(44_000)])],
    ]);
    const sats = mergeCatalog(data);
    expect(sats.map((s) => [s[0], s[2]])).toEqual([
      [25544, index('stations')],
      [41866, index('geo')],
      [44_000, index('other')],
    ]);
  });

  it('prefers supplemental elements, keeps the public name, and adds objects only the operator lists', () => {
    const publicSet = starlink(44_000, '2026-12-03T00:00:00.000000');
    const operatorSet = { ...starlink(44_000, '2026-12-04T00:00:00.000000'), OBJECT_NAME: 'STARLINK-1234 (v1.5)' };
    const data = new Map([
      ['gp:starlink', source([publicSet])],
      ['sup:starlink', source([operatorSet, starlink(101_500)], new Map([[44_000, { source: 'SpaceX-E', rmsKm: 0.4 }]]))],
    ]);
    const decoded = decodeCatalog({
      fetchedAt: '',
      source: '',
      categories: CATEGORIES.map((c) => c.id),
      satellites: mergeCatalog(data),
      failedGroups: [],
    });
    expect(decoded).toHaveLength(2);
    expect(decoded[0].name).toBe('STARLINK-44000');
    expect(decoded[0].omm.EPOCH).toBe(operatorSet.EPOCH);
    expect(decoded[0].supplemental).toEqual({ source: 'SpaceX-E', rmsKm: 0.4 });
    expect(decoded[1].noradId).toBe(101_500);
    expect(decoded[1].category).toBe('starlink');
  });

  it('falls back to the public element set when the supplemental one is stale', () => {
    const data = new Map([
      ['gp:starlink', source([starlink(44_000, '2026-12-04T00:00:00.000000')])],
      ['sup:starlink', source([starlink(44_000, '2026-11-20T00:00:00.000000')])],
    ]);
    const [sat] = decodeCatalog({
      fetchedAt: '',
      source: '',
      categories: CATEGORIES.map((c) => c.id),
      satellites: mergeCatalog(data),
      failedGroups: [],
    });
    expect(sat.supplemental).toBeNull();
    expect(sat.omm.EPOCH).toBe('2026-12-04T00:00:00.000000');
  });

  it('round-trips OMM through the wire format', () => {
    const [sat] = decodeCatalog({
      fetchedAt: '',
      source: '',
      categories: CATEGORIES.map((c) => c.id),
      satellites: mergeCatalog(new Map([['gp:stations', source([ISS_2008.omm])]])),
      failedGroups: [],
    });
    expect(sat.omm).toEqual(ISS_2008.omm);
  });
});
