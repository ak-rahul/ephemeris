import { DEG } from './orbit/constants';

/**
 * The Yale Bright Star Catalogue (5th ed., ~9,100 stars down to magnitude
 * ~6.5, i.e. every star visible to the naked eye), packed by
 * scripts/build-stars.py as little-endian records of
 *   uint16 RA × 100 (deg), int16 Dec × 100 (deg), int16 V mag × 100, int16 B−V × 1000
 * at equinox J2000.
 */
export const STAR_RECORD_BYTES = 8;

export interface StarField {
  count: number;
  /** Unit direction per star in scene axes (TEME of date), xyz. */
  directions: Float32Array;
  /** Visual magnitude. */
  magnitudes: Float32Array;
  /** Linear RGB tint from the B−V colour index. */
  colors: Float32Array;
}

/**
 * Precession from J2000 to a date (IAU 1976, Lieske et al. 1977), as a
 * row-major 3×3 matrix acting on equatorial unit vectors. Over a few
 * decades this moves stars by tenths of a degree; nutation (≤ 20″) and the
 * difference between TEME and the true equator are left out.
 */
export function precessionMatrix(ms: number): number[] {
  const t = (ms - Date.UTC(2000, 0, 1, 12)) / (36525 * 86_400_000);
  const as = DEG / 3600;
  const zeta = (2306.2181 * t + 0.30188 * t * t + 0.017998 * t ** 3) * as;
  const z = (2306.2181 * t + 1.09468 * t * t + 0.018203 * t ** 3) * as;
  const theta = (2004.3109 * t - 0.42665 * t * t - 0.041833 * t ** 3) * as;
  const [cz, sz, cZ, sZ, ct, st] = [Math.cos(zeta), Math.sin(zeta), Math.cos(z), Math.sin(z), Math.cos(theta), Math.sin(theta)];
  return [
    cZ * ct * cz - sZ * sz,
    -cZ * ct * sz - sZ * cz,
    -cZ * st,
    sZ * ct * cz + cZ * sz,
    -sZ * ct * sz + cZ * cz,
    -sZ * st,
    st * cz,
    -st * sz,
    ct,
  ];
}

/** Approximate star colour from B−V: temperature (Ballesteros 2012), then a blackbody tint. */
export function bvToRgb(bv: number): [number, number, number] {
  const b = Math.min(2, Math.max(-0.4, bv));
  const t = 4600 * (1 / (0.92 * b + 1.7) + 1 / (0.92 * b + 0.62));
  // Tanner Helland's blackbody fit, normalised so a 6500 K star is white.
  const k = t / 100;
  const r = k <= 66 ? 255 : 329.698727446 * (k - 60) ** -0.1332047592;
  const g = k <= 66 ? 99.4708025861 * Math.log(k) - 161.1195681661 : 288.1221695283 * (k - 60) ** -0.0755148492;
  const bl = k >= 66 ? 255 : k <= 19 ? 0 : 138.5177312231 * Math.log(k - 10) - 305.0447927307;
  const c = (x: number) => Math.min(255, Math.max(0, x)) / 255;
  return [c(r), c(g), c(bl)];
}

export function decodeStars(buffer: ArrayBuffer, ms: number): StarField {
  const view = new DataView(buffer);
  const count = Math.floor(buffer.byteLength / STAR_RECORD_BYTES);
  const directions = new Float32Array(count * 3);
  const magnitudes = new Float32Array(count);
  const colors = new Float32Array(count * 3);
  const p = precessionMatrix(ms);

  for (let i = 0; i < count; i++) {
    const o = i * STAR_RECORD_BYTES;
    const ra = (view.getUint16(o, true) / 100) * DEG;
    const dec = (view.getInt16(o + 2, true) / 100) * DEG;
    magnitudes[i] = view.getInt16(o + 4, true) / 100;
    const [r, g, b] = bvToRgb(view.getInt16(o + 6, true) / 1000);

    // Equatorial unit vector at J2000, precessed to date, then to scene axes (x, z, -y).
    const x0 = Math.cos(dec) * Math.cos(ra);
    const y0 = Math.cos(dec) * Math.sin(ra);
    const z0 = Math.sin(dec);
    const x = p[0] * x0 + p[1] * y0 + p[2] * z0;
    const y = p[3] * x0 + p[4] * y0 + p[5] * z0;
    const z = p[6] * x0 + p[7] * y0 + p[8] * z0;
    directions[i * 3] = x;
    directions[i * 3 + 1] = z;
    directions[i * 3 + 2] = -y;
    colors.set([r, g, b], i * 3);
  }
  return { count, directions, magnitudes, colors };
}
