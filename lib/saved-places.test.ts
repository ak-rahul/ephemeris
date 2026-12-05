import { describe, expect, it } from 'vitest';
import { MAX_SAVED_PLACES, placeAt, samePlace, withPlace, type SavedPlace } from './saved-places';

const home: SavedPlace = { name: 'Home', latDeg: 51.5, lonDeg: -0.13, altKm: 0 };
const cabin: SavedPlace = { name: 'Cabin', latDeg: 56.8, lonDeg: -5.1, altKm: 0.3 };

describe('samePlace', () => {
  it('is within about a kilometre', () => {
    expect(samePlace(home, { ...home, latDeg: 51.505 })).toBe(true);
    expect(samePlace(home, { ...home, latDeg: 51.52 })).toBe(false);
  });
});

describe('withPlace', () => {
  it('puts the newest first', () => {
    expect(withPlace([home], cabin).map((p) => p.name)).toEqual(['Cabin', 'Home']);
  });

  it('replaces a place of the same name, whatever its case, so it can be moved', () => {
    const moved = withPlace([home, cabin], { ...home, name: 'home ', latDeg: 52 });
    expect(moved.map((p) => p.name)).toEqual(['home', 'Cabin']);
    expect(moved[0].latDeg).toBe(52);
  });

  it('replaces a place at the same spot, so it can be renamed', () => {
    expect(withPlace([home, cabin], { ...home, name: 'Flat' }).map((p) => p.name)).toEqual(['Flat', 'Cabin']);
  });

  it('keeps no more than the limit, dropping the oldest', () => {
    let list: SavedPlace[] = [];
    for (let i = 0; i < MAX_SAVED_PLACES + 2; i++) list = withPlace(list, { ...home, name: `P${i}`, latDeg: i });
    expect(list).toHaveLength(MAX_SAVED_PLACES);
    expect(list[0].name).toBe(`P${MAX_SAVED_PLACES + 1}`);
    expect(list.some((p) => p.name === 'P0')).toBe(false);
  });

  it('ignores a place with no name', () => {
    expect(withPlace([home], { ...cabin, name: '  ' })).toEqual([home]);
  });
});

describe('placeAt', () => {
  it('names the location when it is a saved place', () => {
    expect(placeAt([home, cabin], { latDeg: 56.801, lonDeg: -5.1, altKm: 0 })?.name).toBe('Cabin');
    expect(placeAt([home, cabin], { latDeg: 0, lonDeg: 0, altKm: 0 })).toBeUndefined();
    expect(placeAt([home], null)).toBeUndefined();
  });
});
