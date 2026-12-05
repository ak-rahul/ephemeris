import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { RAD } from './orbit/constants';
import { bvToRgb, decodeStars, precessionMatrix } from './stars';

const file = readFileSync(new URL('../public/data/stars.bin', import.meta.url));
const buffer = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);

describe('star catalogue', () => {
  it('holds every naked-eye star, brightest first', () => {
    const j2000 = Date.UTC(2000, 0, 1, 12);
    const s = decodeStars(buffer, j2000);
    expect(s.count).toBeGreaterThan(9000);
    // Sirius: RA 6h45m08.9s, Dec -16°42'58", V -1.46.
    expect(s.magnitudes[0]).toBeCloseTo(-1.46, 2);
    const [x, y, z] = s.directions.slice(0, 3);
    // Scene axes are (x, z, -y) of equatorial coordinates.
    const ra = Math.atan2(-z, x) * RAD;
    const dec = Math.asin(y) * RAD;
    expect((ra + 360) % 360).toBeCloseTo(101.287, 1);
    expect(dec).toBeCloseTo(-16.716, 1);
  });

  it('precesses by about 50 arcseconds a year', () => {
    const p = precessionMatrix(Date.UTC(2026, 0, 1));
    // Angle the pole moves: about 20"/yr in declination terms, theta.
    const poleShift = Math.acos(p[8]) * RAD * 3600;
    expect(poleShift / 26).toBeCloseTo(20.04, 0);
    // A matrix of a rotation: orthonormal rows.
    expect(p[0] ** 2 + p[1] ** 2 + p[2] ** 2).toBeCloseTo(1, 12);
  });

  it('colours hot stars blue and cool stars red', () => {
    const [rb, , bb] = bvToRgb(-0.3);
    const [rr, , br] = bvToRgb(1.8);
    expect(bb).toBeGreaterThan(rb);
    expect(rr).toBeGreaterThan(br);
  });
});
