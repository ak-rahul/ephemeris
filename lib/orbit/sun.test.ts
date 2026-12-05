import { describe, expect, it } from 'vitest';
import { RAD } from './constants';
import { isInEarthShadow, sunDirectionEci } from './sun';

const declination = (ms: number) => Math.asin(sunDirectionEci(ms)[2]) * RAD;

describe('sunDirectionEci', () => {
  it('is on the equator, toward the vernal equinox, at the March equinox', () => {
    const t = Date.parse('2024-03-20T03:06:00Z');
    const [x, y] = sunDirectionEci(t);
    expect(declination(t)).toBeCloseTo(0, 1);
    expect(x).toBeCloseTo(1, 3);
    expect(y).toBeCloseTo(0, 2);
  });

  it('reaches +23.44 deg at the June solstice and -23.44 deg in December', () => {
    expect(declination(Date.parse('2024-06-20T20:51:00Z'))).toBeCloseTo(23.44, 1);
    expect(declination(Date.parse('2024-12-21T09:20:00Z'))).toBeCloseTo(-23.44, 1);
  });

  it('returns a unit vector', () => {
    const d = sunDirectionEci(Date.parse('2026-12-04T12:00:00Z'));
    expect(Math.hypot(...d)).toBeCloseTo(1, 12);
  });
});

describe('isInEarthShadow', () => {
  const sun: [number, number, number] = [1, 0, 0];
  it('is lit on the day side and beside the Earth', () => {
    expect(isInEarthShadow([1.1, 0, 0], sun, 1)).toBe(false);
    expect(isInEarthShadow([-3, 1.2, 0], sun, 1)).toBe(false);
  });
  it('is dark directly behind the Earth', () => {
    expect(isInEarthShadow([-1.1, 0, 0], sun, 1)).toBe(true);
    expect(isInEarthShadow([-6.6, 0.5, 0.5], sun, 1)).toBe(true);
  });
});
