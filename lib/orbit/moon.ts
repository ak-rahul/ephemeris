import { DEG, EARTH_RADIUS_KM } from './constants';
import type { Vec3 } from './frames';
import { julianDate } from './sun';

/** Mean lunar radius, km. */
export const MOON_RADIUS_KM = 1737.4;

/**
 * Low-precision lunar position (Astronomical Almanac, section D: about 0.3°
 * in direction and 0.2% in distance), geocentric, in the Earth-centred
 * equatorial frame of date (x toward the equinox, z toward the north pole), km.
 */
export function moonPositionEciKm(ms: number): Vec3 {
  const t = (julianDate(ms) - 2_451_545.0) / 36_525;
  const s = (deg: number) => Math.sin(deg * DEG);
  const c = (deg: number) => Math.cos(deg * DEG);

  const lambda =
    218.32 +
    481_267.881 * t +
    6.29 * s(135.0 + 477_198.87 * t) -
    1.27 * s(259.3 - 413_335.36 * t) +
    0.66 * s(235.7 + 890_534.22 * t) +
    0.21 * s(269.9 + 954_397.74 * t) -
    0.19 * s(357.5 + 35_999.05 * t) -
    0.11 * s(186.5 + 966_404.03 * t);
  const beta =
    5.13 * s(93.3 + 483_202.02 * t) +
    0.28 * s(228.2 + 960_400.89 * t) -
    0.28 * s(318.3 + 6_003.15 * t) -
    0.17 * s(217.6 - 407_332.21 * t);
  const parallax =
    0.9508 +
    0.0518 * c(135.0 + 477_198.87 * t) +
    0.0095 * c(259.3 - 413_335.36 * t) +
    0.0078 * c(235.7 + 890_534.22 * t) +
    0.0028 * c(269.9 + 954_397.74 * t);

  const r = EARTH_RADIUS_KM / Math.sin(parallax * DEG);
  const l = c(beta) * c(lambda);
  const m = 0.9175 * c(beta) * s(lambda) - 0.3978 * s(beta);
  const n = 0.3978 * c(beta) * s(lambda) + 0.9175 * s(beta);
  return [l * r, m * r, n * r];
}
