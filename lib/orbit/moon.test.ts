import { describe, expect, it } from 'vitest';
import { RAD } from './constants';
import { moonPositionEciKm } from './moon';
import { sunDirectionEci } from './sun';

const angle = (a: number[], b: number[]) => {
  const la = Math.hypot(a[0], a[1], a[2]);
  const lb = Math.hypot(b[0], b[1], b[2]);
  return Math.acos((a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (la * lb)) * RAD;
};

describe('moonPositionEciKm', () => {
  it('lines up with the Sun at the total solar eclipse of 8 April 2024', () => {
    const t = Date.parse('2024-04-08T18:17:00Z');
    const moon = moonPositionEciKm(t);
    // Geocentrically the Moon sits within about a degree of the Sun at a total eclipse (parallax does the rest).
    expect(angle(moon, sunDirectionEci(t))).toBeLessThan(1);
    // It was just past perigee: about 360,000 km.
    expect(Math.hypot(...moon)).toBeGreaterThan(355_000);
    expect(Math.hypot(...moon)).toBeLessThan(365_000);
  });

  it('is opposite the Sun at the total lunar eclipse of 14 March 2025', () => {
    const t = Date.parse('2025-03-14T06:58:00Z');
    expect(angle(moonPositionEciKm(t), sunDirectionEci(t))).toBeGreaterThan(178.5);
  });
});
