import { describe, expect, it } from 'vitest';
import { DAY_MS } from './orbit/constants';
import { readSharedView, samePlace, shareUrl, withoutSharedMoment } from './share-link';

const NOW = Date.UTC(2026, 11, 5, 18, 0, 0);
const BASE = 'https://ephemeris.example/?sat=1';

describe('shareUrl', () => {
  it('writes the satellite alone for a live view', () => {
    expect(shareUrl(BASE, { sat: 25544 })).toBe('https://ephemeris.example/?sat=25544');
  });

  it('adds the time in UTC, to the second', () => {
    expect(shareUrl(BASE, { sat: 25544, time: NOW + 1234 })).toBe(
      'https://ephemeris.example/?sat=25544&t=2026-12-05T18%3A00%3A01Z',
    );
  });

  it('rounds the location to about a kilometre', () => {
    const url = new URL(shareUrl(BASE, { sat: 25544, observer: { latDeg: 51.477928, lonDeg: -0.001545, altKm: 0.05 } }));
    expect(url.searchParams.get('lat')).toBe('51.48');
    expect(url.searchParams.get('lon')).toBe('-0.00');
  });

  it('drops parts of an earlier shared view it was not given', () => {
    expect(shareUrl('https://e.example/?sat=5&t=2026-12-05T18:00:00Z&lat=1&lon=2', {})).toBe('https://e.example/');
  });
});

describe('readSharedView', () => {
  it('reads back what shareUrl writes', () => {
    const view = { sat: 25544, time: NOW, observer: { latDeg: 51.48, lonDeg: -0.01, altKm: 0 } };
    const read = readSharedView(new URL(shareUrl(BASE, view)).search, NOW);
    expect(read).toEqual({ ...view, rejected: [] });
  });

  it('is empty for a plain address', () => {
    expect(readSharedView('', NOW)).toEqual({ rejected: [] });
  });

  it('rejects malformed parts and keeps the rest', () => {
    const read = readSharedView('?sat=abc&t=tomorrow&lat=95&lon=0', NOW);
    expect(read).toEqual({ rejected: ['sat', 't', 'location'] });
    expect(readSharedView('?sat=25544&lat=10', NOW)).toEqual({ sat: 25544, rejected: ['location'] });
    expect(readSharedView('?lat=&lon=', NOW).rejected).toEqual(['location']);
  });

  it('accepts only UTC ISO times, and only within thirty days', () => {
    expect(readSharedView('?t=2026-12-05T18:00Z', NOW).time).toBe(NOW);
    expect(readSharedView('?t=2026-12-05T18:00:00', NOW).rejected).toEqual(['t']); // local time: ambiguous
    expect(readSharedView('?t=1765000000000', NOW).rejected).toEqual(['t']);
    const far = new Date(NOW + 31 * DAY_MS).toISOString();
    expect(readSharedView(`?t=${far}`, NOW).rejected).toEqual(['t']);
  });
});

describe('withoutSharedMoment', () => {
  it('keeps the satellite and anything else, drops time and place', () => {
    expect(withoutSharedMoment('https://e.example/?sat=5&t=x&lat=1&lon=2&utm=a')).toBe('https://e.example/?sat=5&utm=a');
  });
});

describe('samePlace', () => {
  it('matches places within the rounding of a link', () => {
    const here = { latDeg: 51.4779, lonDeg: -0.0015, altKm: 0 };
    expect(samePlace(here, { latDeg: 51.48, lonDeg: -0.0, altKm: 0 })).toBe(true);
    expect(samePlace(here, { latDeg: 51.5, lonDeg: -0.0, altKm: 0 })).toBe(false);
    expect(samePlace(null, here)).toBe(false);
  });
});
