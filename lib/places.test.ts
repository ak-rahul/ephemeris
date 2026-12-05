import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fold, placeLabel, searchPlaces, type PlaceRow } from './places';

const ROWS: PlaceRow[] = [
  ['London', 'England', 'United Kingdom', 51.51, -0.13],
  ['São Paulo', '', 'Brazil', -23.55, -46.64],
  ['Portland', 'Oregon', 'United States', 45.52, -122.68],
  ['Köln', 'North Rhine-Westphalia', 'Germany', 50.93, 6.95],
  ['London', 'Ontario', 'Canada', 42.98, -81.23],
  ['Portland', 'Maine', 'United States', 43.66, -70.26],
  ['New Londonderry', '', 'Nowhere', 0, 0],
];

describe('fold', () => {
  it('drops case and accents', () => {
    expect(fold('  São Paulo ')).toBe('sao paulo');
    expect(fold('Köln')).toBe('koln');
  });
});

describe('searchPlaces', () => {
  it('puts the larger place first among equal matches', () => {
    expect(searchPlaces(ROWS, 'london').map((p) => p.country)).toEqual(['United Kingdom', 'Canada', 'Nowhere']);
  });

  it('ranks whole names over prefixes over later words', () => {
    expect(searchPlaces(ROWS, 'londonderry').map((p) => p.name)).toEqual(['New Londonderry']);
    expect(searchPlaces(ROWS, 'lon').map((p) => p.name)).toEqual(['London', 'London', 'New Londonderry']);
  });

  it('finds names without their accents', () => {
    expect(searchPlaces(ROWS, 'sao p')[0].name).toBe('São Paulo');
    expect(searchPlaces(ROWS, 'koln')[0].name).toBe('Köln');
  });

  it('narrows by region or country after a comma', () => {
    expect(searchPlaces(ROWS, 'portland, maine').map((p) => p.region)).toEqual(['Maine']);
    expect(searchPlaces(ROWS, 'london, can').map((p) => p.region)).toEqual(['Ontario']);
  });

  it('finds nothing for an empty or unknown name', () => {
    expect(searchPlaces(ROWS, '  ')).toEqual([]);
    expect(searchPlaces(ROWS, 'atlantis')).toEqual([]);
  });

  it('labels a place with the region only when there is one', () => {
    const [p] = searchPlaces(ROWS, 'portland, oregon');
    expect(placeLabel(p)).toBe('Portland, Oregon, United States');
    expect(placeLabel(searchPlaces(ROWS, 'sao paulo')[0])).toBe('São Paulo, Brazil');
  });
});

describe('the bundled place list', () => {
  const rows = JSON.parse(readFileSync(join(process.cwd(), 'public/data/cities.json'), 'utf8')) as PlaceRow[];

  it('holds well-formed rows', () => {
    expect(rows.length).toBeGreaterThan(5000);
    for (const [name, region, country, lat, lon] of rows) {
      expect(typeof name === 'string' && name.length > 0).toBe(true);
      expect(typeof region).toBe('string');
      expect(typeof country).toBe('string');
      expect(Math.abs(lat)).toBeLessThanOrEqual(90);
      expect(Math.abs(lon)).toBeLessThanOrEqual(180);
    }
  });

  it('finds the places people mean', () => {
    expect(searchPlaces(rows, 'london')[0].country).toBe('United Kingdom');
    expect(searchPlaces(rows, 'paris')[0].country).toBe('France');
    expect(searchPlaces(rows, 'nairobi')[0].latDeg).toBeCloseTo(-1.28, 1);
    expect(searchPlaces(rows, 'reykjavik')[0].name).toBe('Reykjavík');
  });
});
